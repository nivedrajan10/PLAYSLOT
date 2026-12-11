import QRCode from "qrcode";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";

export async function GET() {
  const { user, error } = await requireRole(["USER"]);
  if (error) return error;

  const bookings = await prisma.booking.findMany({
    where: { userId: user.id },
    include: {
      venue: {
        select: {
          id: true,
          name: true,
          slug: true,
          address: true,
          city: true,
          cancellationPolicy: true,
          timezone: true,
        },
      },
      slots: {
        include: {
          court: { include: { sport: true } },
        },
        orderBy: { startMinute: "asc" },
      },
      payments: true,
      refunds: true,
      review: true,
      splitInvites: true,
    },
    orderBy: { createdAt: "desc" },
  });

  const enriched = await Promise.all(
    bookings.map(async (b) => {
      const qrDataUrl = await QRCode.toDataURL(
        JSON.stringify({
          bookingCode: b.bookingCode,
          qrToken: b.qrToken,
          venue: b.venue.name,
        }),
        { width: 200, margin: 1 }
      );
      return { ...b, qrDataUrl };
    })
  );

  return NextResponse.json({ bookings: enriched });
}
