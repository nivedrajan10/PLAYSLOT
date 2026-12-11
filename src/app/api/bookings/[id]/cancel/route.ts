import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { verifyCsrfOrigin } from "@/lib/auth/csrf";
import { getPaymentProvider } from "@/lib/payments/provider";
import { dispatchNotification } from "@/lib/notifications/mailer";
import { writeAuditLog } from "@/lib/audit";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const { user, error } = await requireRole(["USER"]);
  if (error) return error;

  const { id } = await context.params;
  const body = await request.json().catch(() => ({}));
  const reason =
    typeof body?.reason === "string" && body.reason.trim()
      ? body.reason.trim()
      : "Cancelled by player";

  const booking = await prisma.booking.findFirst({
    where: { id, userId: user.id },
    include: {
      venue: true,
      slots: { orderBy: { startTimeUtc: "asc" } },
      payments: true,
    },
  });

  if (!booking) {
    return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  }
  if (booking.status !== "CONFIRMED") {
    return NextResponse.json(
      { error: "Only confirmed bookings can be cancelled" },
      { status: 400 }
    );
  }

  const firstStart = booking.slots[0]?.startTimeUtc ?? new Date();
  const hoursUntilStart = (firstStart.getTime() - Date.now()) / 3_600_000;

  let refundPct = 0;
  if (booking.venue.cancellationPolicy === "FREE_BEFORE_4H") {
    refundPct = hoursUntilStart >= 4 ? 100 : 50;
  } else if (booking.venue.cancellationPolicy === "PARTIAL_BEFORE_2H") {
    refundPct = hoursUntilStart >= 2 ? 50 : 0;
  } else {
    refundPct = 0;
  }

  const refundAmountInr = Math.round(booking.totalInr * (refundPct / 100) * 100) / 100;

  await prisma.$transaction(async (tx) => {
    await tx.booking.update({
      where: { id: booking.id },
      data: {
        status: "CANCELLED",
        cancelledAt: new Date(),
        cancellationReason: reason,
      },
    });
    // Release activeSlotKey so other players can book this slot immediately!
    await tx.bookingSlot.updateMany({
      where: { bookingId: booking.id },
      data: { activeSlotKey: null },
    });
  });

  const captured = booking.payments.find((p) => p.status === "CAPTURED");
  if (captured && refundAmountInr > 0) {
    const provider = getPaymentProvider();
    const ref = await provider.refundPayment({
      paymentId: captured.providerPaymentId ?? captured.providerOrderId,
      amountInr: refundAmountInr,
      reason,
    });
    await prisma.refund.create({
      data: {
        bookingId: booking.id,
        paymentId: captured.id,
        amountInr: refundAmountInr,
        reason: `${booking.venue.cancellationPolicy} (${refundPct}% refund): ${reason}`,
        providerRefundId: ref.providerRefundId,
        status: ref.status,
        processedById: user.id,
      },
    });
    if (refundPct === 100) {
      await prisma.payment.update({
        where: { id: captured.id },
        data: { status: "REFUNDED" },
      });
    }
  }

  await dispatchNotification({
    userId: user.id,
    email: user.email,
    type: "CANCELLATION",
    title: `Booking Cancelled: ${booking.bookingCode}`,
    message:
      refundAmountInr > 0
        ? `Refund of ₹${refundAmountInr} (${refundPct}%) has been initiated.`
        : "Booking cancelled per venue non-refundable policy.",
    link: "/bookings",
    emailSubject: `PlaySlot Cancellation — ${booking.bookingCode}`,
  });

  await writeAuditLog({
    actorId: user.id,
    actorRole: user.role,
    action: "BOOKING_CANCELLED_BY_USER",
    entityType: "Booking",
    entityId: booking.id,
    metadata: { refundAmountInr, refundPct },
  });

  return NextResponse.json({
    cancelled: true,
    refundAmountInr,
    refundPct,
  });
}
