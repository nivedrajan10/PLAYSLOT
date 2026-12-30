import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { verifyCsrfOrigin } from "@/lib/auth/csrf";
import { writeAuditLog } from "@/lib/audit";
import { getPaymentProvider } from "@/lib/payments/provider";
import { dispatchNotification } from "@/lib/notifications/mailer";
import { canAdminCancelBooking } from "@/lib/bookings";

const bookingActionSchema = z.object({
  bookingId: z.string().min(1),
  action: z.enum(["CONFIRM", "CANCEL", "NO_SHOW", "COMPLETE"]),
  reason: z.string().max(300).optional(),
});

export async function GET() {
  const { error } = await requireRole(["VENUE_ADMIN"]);
  if (error) return error;

  const now = new Date();
  const bookings = await prisma.booking.findMany({
    where: {
      slots: {
        some: {
          endTimeUtc: { gt: now },
        },
      },
    },
    include: {
      user: { select: { name: true, email: true, phone: true } },
      venue: { select: { id: true, name: true, gstin: true, address: true, isFreeBooking: true } },
      slots: {
        include: { court: { include: { sport: true } } },
        orderBy: { startTimeUtc: "asc" },
      },
      payments: true,
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  // Order soonest upcoming reservation first
  bookings.sort((a, b) => {
    const aTime = a.slots[0]?.startTimeUtc.getTime() ?? Number.MAX_SAFE_INTEGER;
    const bTime = b.slots[0]?.startTimeUtc.getTime() ?? Number.MAX_SAFE_INTEGER;
    return aTime - bTime;
  });

  return NextResponse.json({ bookings });
}

export async function PATCH(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const { user, error } = await requireRole(["VENUE_ADMIN"]);
  if (error) return error;

  const body = await request.json();
  const parsed = bookingActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid booking action" }, { status: 400 });
  }

  const booking = await prisma.booking.findUnique({
    where: { id: parsed.data.bookingId },
    include: { user: true, payments: true, venue: true },
  });
  if (!booking) {
    return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  }

  const statusMap = {
    CONFIRM: "CONFIRMED",
    CANCEL: "CANCELLED",
    NO_SHOW: "NO_SHOW",
    COMPLETE: "COMPLETED",
  } as const;
  const nextStatus = statusMap[parsed.data.action];

  if (nextStatus === "CANCELLED" && !canAdminCancelBooking(booking.status)) {
    return NextResponse.json(
      {
        error:
          booking.status === "COMPLETED"
            ? "Played bookings cannot be cancelled or refunded."
            : "This booking can no longer be cancelled.",
      },
      { status: 400 }
    );
  }

  if (booking.status === "CANCELLED") {
    return NextResponse.json(
      { error: "Cancelled bookings cannot be updated." },
      { status: 400 }
    );
  }

  if (nextStatus === "CANCELLED") {
    await prisma.$transaction(async (tx) => {
      await tx.booking.update({
        where: { id: booking.id },
        data: {
          status: "CANCELLED",
          cancelledAt: new Date(),
          cancellationReason: parsed.data.reason ?? "Cancelled by Venue Admin",
        },
      });
      await tx.bookingSlot.updateMany({
        where: { bookingId: booking.id },
        data: { activeSlotKey: null },
      });
    });

    const captured = booking.payments.find(
      (p) => p.status === "CAPTURED" && p.amountInr > 0
    );
    if (captured) {
      const provider = getPaymentProvider();
      const ref = await provider.refundPayment({
        paymentId: captured.providerPaymentId ?? captured.providerOrderId,
        amountInr: booking.totalInr,
        reason: parsed.data.reason ?? "Venue cancellation",
      });
      await prisma.refund.create({
        data: {
          bookingId: booking.id,
          paymentId: captured.id,
          amountInr: booking.totalInr,
          reason: parsed.data.reason ?? "Cancelled by Venue Admin",
          providerRefundId: ref.providerRefundId,
          status: ref.status,
          processedById: user.id,
        },
      });
      await prisma.payment.update({
        where: { id: captured.id },
        data: { status: "REFUNDED" },
      });
    }
  } else {
    await prisma.booking.update({
      where: { id: booking.id },
      data: { status: nextStatus },
    });
  }

  await dispatchNotification({
    userId: booking.userId,
    email: booking.user.email,
    type: nextStatus === "CANCELLED" ? "CANCELLATION" : "BOOKING_CONFIRMED",
    title: `Booking ${booking.bookingCode}: ${nextStatus}`,
    message: `${booking.venue.name} updated your booking status to ${nextStatus}.`,
    link: "/bookings",
  });

  await writeAuditLog({
    actorId: user.id,
    actorRole: user.role,
    action: `BOOKING_${nextStatus}`,
    entityType: "Booking",
    entityId: booking.id,
  });

  return NextResponse.json({ status: nextStatus });
}
