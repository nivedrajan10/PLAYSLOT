import crypto from "node:crypto";
import QRCode from "qrcode";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { verifyCsrfOrigin } from "@/lib/auth/csrf";
import { confirmBookingFromLock, SlotConflictError } from "@/lib/slots/engine";
import { dispatchNotification } from "@/lib/notifications/mailer";
import { writeAuditLog } from "@/lib/audit";
import { minutesToTime12 } from "@/lib/utils";

const confirmFreeSchema = z.object({
  lockGroupId: z.string().min(1),
  notes: z.string().max(300).optional().nullable(),
});

export async function POST(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const { user, error } = await requireRole(["USER"]);
  if (error) return error;

  const body = await request.json();
  const parsed = confirmFreeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid free booking request" },
      { status: 400 }
    );
  }

  const now = new Date();
  const locks = await prisma.slotLock.findMany({
    where: {
      lockGroupId: parsed.data.lockGroupId,
      userId: user.id,
      expiresAt: { gt: now },
    },
    include: { court: { include: { venue: true } } },
  });

  if (locks.length === 0) {
    return NextResponse.json(
      { error: "Slot hold expired. Please re-select slots." },
      { status: 409 }
    );
  }

  const allFree = locks.every(
    (l) => l.court.venue.isFreeBooking && l.priceInr === 0
  );
  if (!allFree) {
    return NextResponse.json(
      { error: "Only Free Sports Grounds can be confirmed without payment." },
      { status: 403 }
    );
  }

  try {
    const booking = await confirmBookingFromLock({
      lockGroupId: parsed.data.lockGroupId,
      userId: user.id,
      notes: parsed.data.notes,
      provider: "FREE_BOOKING",
      providerOrderId: `free_order_${crypto.randomBytes(6).toString("hex")}`,
      providerPaymentId: `free_confirm_${crypto.randomBytes(6).toString("hex")}`,
      providerSignature: "free_verified",
    });

    const qrPayload = JSON.stringify({
      bookingCode: booking.bookingCode,
      qrToken: booking.qrToken,
      venue: booking.venue.name,
      free: true,
    });
    const qrDataUrl = await QRCode.toDataURL(qrPayload, {
      width: 240,
      margin: 1,
    });

    const firstSlot = booking.slots[0];
    const slotDesc = firstSlot
      ? `${firstSlot.slotDate} at ${minutesToTime12(firstSlot.startMinute)}`
      : "your scheduled time";

    await dispatchNotification({
      userId: user.id,
      email: user.email,
      type: "BOOKING_CONFIRMED",
      title: `Free Booking Confirmed: ${booking.bookingCode}`,
      message: `${booking.venue.name} reserved (Free) for ${slotDesc}. Show your QR pass at check-in.`,
      link: "/bookings",
      emailSubject: `PlaySlot Free Ground Pass — ${booking.bookingCode}`,
    });

    await writeAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: "FREE_BOOKING_CONFIRMED",
      entityType: "Booking",
      entityId: booking.id,
      metadata: { bookingCode: booking.bookingCode, venueId: booking.venueId },
    });

    return NextResponse.json({ booking, qrDataUrl }, { status: 201 });
  } catch (err) {
    if (err instanceof SlotConflictError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    console.error("Confirm free booking error:", err);
    return NextResponse.json(
      { error: "Free booking confirmation failed" },
      { status: 500 }
    );
  }
}
