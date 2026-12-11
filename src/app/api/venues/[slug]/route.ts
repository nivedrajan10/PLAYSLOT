import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth/session";
import { getCourtAvailability } from "@/lib/slots/engine";
import { getLocalDateString } from "@/lib/timezone";

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const url = new URL(request.url);
  const courtId = url.searchParams.get("courtId");
  const dateParam = url.searchParams.get("date");
  const user = await getSessionUser();

  const venue = await prisma.venue.findUnique({
    where: { slug },
    include: {
      courts: {
        where: { isActive: true },
        include: { sport: true },
        orderBy: { name: "asc" },
      },
      reviews: {
        include: { user: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
        take: 20,
      },
      coupons: {
        where: { isActive: true, validTo: { gt: new Date() } },
      },
    },
  });

  if (!venue || venue.status !== "APPROVED") {
    return NextResponse.json({ error: "Venue not found" }, { status: 404 });
  }

  const targetCourtId = courtId || venue.courts[0]?.id;
  const targetDate =
    dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)
      ? dateParam
      : getLocalDateString(new Date(), venue.timezone || "Asia/Kolkata");

  const availability = targetCourtId
    ? await getCourtAvailability({
        courtId: targetCourtId,
        slotDate: targetDate,
        currentUserId: user?.id ?? null,
      })
    : null;

  const isFavorited = user
    ? Boolean(
        await prisma.favorite.findUnique({
          where: { userId_venueId: { userId: user.id, venueId: venue.id } },
        })
      )
    : false;

  return NextResponse.json({
    venue,
    availability,
    selectedDate: targetDate,
    isFavorited,
  });
}
