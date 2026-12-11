import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth/session";
import { PublicShell } from "@/components/layout/public-shell";
import { VenueBookingClient } from "@/components/booking/venue-booking-client";
import { getLocalDateString } from "@/lib/timezone";

export const dynamic = "force-dynamic";

export default async function VenueDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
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
    notFound();
  }

  const isFavorite = user
    ? Boolean(
        await prisma.favorite.findUnique({
          where: { userId_venueId: { userId: user.id, venueId: venue.id } },
        })
      )
    : false;

  const initialDate = getLocalDateString(new Date(), venue.timezone || "Asia/Kolkata");

  return (
    <PublicShell user={user}>
      <VenueBookingClient
        venue={{
          ...venue,
          reviews: venue.reviews.map((r) => ({
            ...r,
            createdAt: r.createdAt.toISOString(),
          })),
        }}
        initialDate={initialDate}
        initialFavorite={isFavorite}
        isPlayerLoggedIn={user?.role === "USER"}
      />
    </PublicShell>
  );
}
