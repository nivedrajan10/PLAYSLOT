import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { verifyCsrfOrigin } from "@/lib/auth/csrf";
import { localSlotToUtc } from "@/lib/timezone";
import { calculateSlotPrice } from "@/lib/slots/engine";
import { dispatchNotification } from "@/lib/notifications/mailer";
import { minutesToTime12 } from "@/lib/utils";

const rescheduleSchema = z.object({
  courtId: z.string().min(1),
  slotDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startMinute: z.coerce.number().int().min(0).max(1410),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const { user, error } = await requireRole(["USER"]);
  if (error) return error;

  const { id } = await context.params;
  const body = await request.json();
  const parsed = rescheduleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid reschedule request" }, { status: 400 });
  }

  const booking = await prisma.booking.findFirst({
    where: { id, userId: user.id, status: "CONFIRMED" },
    include: {
      venue: true,
      slots: { orderBy: { startTimeUtc: "asc" } },
    },
  });
  if (!booking) {
    return NextResponse.json({ error: "Confirmed booking not found" }, { status: 404 });
  }

  const court = await prisma.court.findFirst({
    where: { id: parsed.data.courtId, venueId: booking.venueId, isActive: true },
    include: { pricingRules: { where: { isActive: true } } },
  });
  if (!court) {
    return NextResponse.json({ error: "Target court unavailable at this venue" }, { status: 404 });
  }

  const tz = booking.venue.timezone || "Asia/Kolkata";
  const newKey = `${court.id}:${parsed.data.slotDate}:${parsed.data.startMinute}`;
  const endMinute = parsed.data.startMinute + court.slotDurationMin;

  try {
    await prisma.$transaction(async (tx) => {
      const existing = await tx.bookingSlot.findFirst({
        where: {
          courtId: court.id,
          slotDate: parsed.data.slotDate,
          activeSlotKey: { not: null },
          startMinute: { lt: endMinute },
          endMinute: { gt: parsed.data.startMinute },
        },
      });
      if (existing) {
        throw new Error("Selected reschedule slot overlaps an existing booking");
      }

      const blocked = await tx.blockedSlot.findFirst({
        where: {
          courtId: court.id,
          slotDate: parsed.data.slotDate,
          startMinute: { lt: endMinute },
          endMinute: { gt: parsed.data.startMinute },
        },
      });
      if (blocked) {
        throw new Error("Selected reschedule slot is blocked for maintenance");
      }

      const pricing = calculateSlotPrice(
        court.basePriceInr,
        court.pricingRules,
        parsed.data.slotDate,
        parsed.data.startMinute,
        tz
      );

      // Release old slots and attach new slot
      await tx.bookingSlot.deleteMany({ where: { bookingId: booking.id } });
      await tx.bookingSlot.create({
        data: {
          bookingId: booking.id,
          courtId: court.id,
          slotDate: parsed.data.slotDate,
          startMinute: parsed.data.startMinute,
          endMinute,
          startTimeUtc: localSlotToUtc(parsed.data.slotDate, parsed.data.startMinute, tz),
          endTimeUtc: localSlotToUtc(parsed.data.slotDate, endMinute, tz),
          priceInr: pricing.priceInr,
          activeSlotKey: newKey,
        },
      });
    });

    await dispatchNotification({
      userId: user.id,
      email: user.email,
      type: "BOOKING_CONFIRMED",
      title: `Rescheduled: ${booking.bookingCode}`,
      message: `Moved to ${parsed.data.slotDate} at ${minutesToTime12(parsed.data.startMinute)}.`,
      link: "/bookings",
    });

    return NextResponse.json({ rescheduled: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not reschedule" },
      { status: 409 }
    );
  }
}
