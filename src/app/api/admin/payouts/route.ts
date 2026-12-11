import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { minutesToTime12 } from "@/lib/utils";

export async function GET() {
  const { user, error } = await requireRole(["VENUE_ADMIN"]);
  if (error) return error;

  const bookings = await prisma.booking.findMany({
    where: {
      venue: { ownerId: user.id },
      status: { in: ["CONFIRMED", "COMPLETED"] },
    },
    include: {
      venue: { select: { name: true } },
      slots: true,
    },
  });

  const refunds = await prisma.refund.findMany({
    where: { booking: { venue: { ownerId: user.id } } },
    select: { amountInr: true },
  });

  const grossInr = bookings.reduce((s, b) => s + b.totalInr, 0);
  const gstInr = bookings.reduce((s, b) => s + b.gstInr, 0);
  const commissionInr = bookings.reduce((s, b) => s + b.platformFeeInr, 0);
  const refundedInr = refunds.reduce((s, r) => s + r.amountInr, 0);
  const netPayoutInr = Math.max(0, grossInr - commissionInr - refundedInr);

  const byVenueMap = new Map<string, { label: string; revenue: number; bookings: number }>();
  const peakHoursMap = new Map<number, number>();

  for (const b of bookings) {
    const cur = byVenueMap.get(b.venue.name) ?? {
      label: b.venue.name.slice(0, 18),
      revenue: 0,
      bookings: 0,
    };
    cur.revenue += Math.round(b.totalInr - b.platformFeeInr);
    cur.bookings += 1;
    byVenueMap.set(b.venue.name, cur);

    for (const slot of b.slots) {
      const hourStart = Math.floor(slot.startMinute / 60) * 60;
      peakHoursMap.set(hourStart, (peakHoursMap.get(hourStart) ?? 0) + 1);
    }
  }

  const peakHours = Array.from(peakHoursMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([min, count]) => ({ label: minutesToTime12(min), bookings: count }));

  return NextResponse.json({
    summary: {
      grossInr,
      gstInr,
      commissionInr,
      refundedInr,
      netPayoutInr,
      totalPaidBookings: bookings.length,
    },
    byVenue: Array.from(byVenueMap.values()),
    peakHours,
  });
}
