import QRCode from "qrcode";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { verifyCsrfOrigin } from "@/lib/auth/csrf";
import { getPaymentProvider } from "@/lib/payments/provider";
import { confirmBookingFromLock, SlotConflictError } from "@/lib/slots/engine";
import { dispatchNotification } from "@/lib/notifications/mailer";
import { writeAuditLog } from "@/lib/audit";
import { minutesToTime12 } from "@/lib/utils";

const verifySchema = z.object({
  lockGroupId: z.string().min(1),
  orderId: z.string().min(1),
  paymentId: z.string().min(1),
  signature: z.string().min(1),
  couponCode: z.string().optional().nullable(),
  notes: z.string().max(300).optional().nullable(),
});

export async function POST(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const { user, error } = await requireRole(["USER"]);
  if (error) return error;

  const body = await request.json();
  const parsed = verifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payment verification payload" }, { status: 400 });
  }

  const provider = getPaymentProvider();
  const valid = provider.verifySignature({
    orderId: parsed.data.orderId,
    paymentId: parsed.data.paymentId,
    signature: parsed.data.signature,
  });

  if (!valid) {
    return NextResponse.json({ error: "Payment signature verification failed" }, { status: 400 });
  }

  try {
    const booking = await confirmBookingFromLock({
      lockGroupId: parsed.data.lockGroupId,
      userId: user.id,
      couponCode: parsed.data.couponCode,
      notes: parsed.data.notes,
      provider: provider.name,
      providerOrderId: parsed.data.orderId,
      providerPaymentId: parsed.data.paymentId,
      providerSignature: parsed.data.signature,
    });

    const qrPayload = JSON.stringify({
      bookingCode: booking.bookingCode,
      qrToken: booking.qrToken,
      venue: booking.venue.name,
    });
    const qrDataUrl = await QRCode.toDataURL(qrPayload, { width: 240, margin: 1 });

    const firstSlot = booking.slots[0];
    const slotDesc = firstSlot
      ? `${firstSlot.slotDate} at ${minutesToTime12(firstSlot.startMinute)}`
      : "your scheduled time";

    await dispatchNotification({
      userId: user.id,
      email: user.email,
      type: "BOOKING_CONFIRMED",
      title: `Confirmed: ${booking.bookingCode}`,
      message: `${booking.venue.name} booked for ${slotDesc}. Show your QR pass at check-in.`,
      link: "/bookings",
      emailSubject: `PlaySlot Confirmation — ${booking.bookingCode}`,
    });

    await writeAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: "BOOKING_CONFIRMED",
      entityType: "Booking",
      entityId: booking.id,
      metadata: { bookingCode: booking.bookingCode, totalInr: booking.totalInr },
    });

    return NextResponse.json({ booking, qrDataUrl }, { status: 201 });
  } catch (err) {
    if (err instanceof SlotConflictError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    console.error("Verify payment error:", err);
    return NextResponse.json({ error: "Booking confirmation failed" }, { status: 500 });
  }
}
