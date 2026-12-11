import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth/session";
import { PublicShell } from "@/components/layout/public-shell";
import { VenueCard, type VenueCardData } from "@/components/home/venue-card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ArrowRight, MapPin, Search, ShieldCheck, Sparkles, Timer, TicketPercent } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getSessionUser();

  const [sports, venuesRaw, activeCoupons, unreadCount, favoriteRows] = await Promise.all([
    prisma.sport.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    }),
    prisma.venue.findMany({
      where: { status: "APPROVED" },
      include: {
        courts: {
          where: { isActive: true },
          include: { sport: true },
        },
      },
      orderBy: [{ ratingAvg: "desc" }, { reviewCount: "desc" }],
      take: 12,
    }),
    prisma.coupon.findMany({
      where: { isActive: true, validTo: { gt: new Date() } },
      take: 3,
      orderBy: { createdAt: "desc" },
    }),
    user
      ? prisma.notification.count({ where: { userId: user.id, isRead: false } })
      : Promise.resolve(0),
    user
      ? prisma.favorite.findMany({
          where: { userId: user.id },
          select: { venueId: true },
        })
      : Promise.resolve([]),
  ]);

  const favSet = new Set(favoriteRows.map((f) => f.venueId));

  const venueCards: VenueCardData[] = venuesRaw.map((v) => {
    const sportMap = new Map<string, { name: string; emoji: string; slug: string }>();
    let minPrice = Infinity;
    for (const c of v.courts) {
      if (c.basePriceInr < minPrice) minPrice = c.basePriceInr;
      sportMap.set(c.sport.slug, {
        name: c.sport.name,
        emoji: c.sport.emoji,
        slug: c.sport.slug,
      });
    }
    return {
      id: v.id,
      name: v.name,
      slug: v.slug,
      city: v.city,
      address: v.address,
      photos: v.photos,
      amenities: v.amenities,
      isIndoor: v.isIndoor,
      ratingAvg: v.ratingAvg,
      reviewCount: v.reviewCount,
      minPrice: minPrice === Infinity ? 500 : minPrice,
      sports: Array.from(sportMap.values()),
      isFavorited: favSet.has(v.id),
    };
  });

  const userCity = user?.city || "Bengaluru";
  const nearbyVenues = venueCards.filter((v) => v.city === userCity).slice(0, 3);
  const topRatedVenues = venueCards.slice(0, 6);

  return (
    <PublicShell user={user} unreadNotifications={unreadCount}>
      {/* Hero Banner */}
      <section className="relative overflow-hidden border-b border-border/60 bg-gradient-to-br from-background via-background to-primary/10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10 sm:py-16">
          <div className="max-w-3xl space-y-5">
            <Badge className="gap-1.5 px-3 py-1 text-xs">
              <Sparkles className="h-3.5 w-3.5" /> Live Slot Locking &bull; Zero Double-Bookings
            </Badge>
            <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
              Find Your Turf. <span className="text-primary">Lock Your Slot.</span> Play Today.
            </h1>
            <p className="text-sm sm:text-base text-muted-foreground max-w-2xl">
              Discover FIFA-grade football turfs, BWF badminton arenas, box cricket nets, and heated swimming pools across Bengaluru, Mumbai, and Delhi NCR.
            </p>

            {/* Quick Search Bar */}
            <form
              action="/explore"
              className="flex flex-col sm:flex-row gap-2.5 rounded-2xl border border-border bg-card p-2 shadow-lg max-w-2xl"
            >
              <div className="flex flex-1 items-center gap-2 px-3">
                <Search className="h-4 w-4 text-muted-foreground shrink-0" />
                <input
                  name="q"
                  placeholder="Search venue, turf, or locality..."
                  className="w-full bg-transparent py-2 text-sm outline-none placeholder:text-muted-foreground"
                />
              </div>
              <select
                name="city"
                defaultValue=""
                aria-label="City"
                className="rounded-xl border border-border bg-background px-3 py-2 text-sm font-medium"
              >
                <option value="">All Cities</option>
                <option value="Bengaluru">Bengaluru</option>
                <option value="Mumbai">Mumbai</option>
                <option value="Delhi NCR">Delhi NCR</option>
              </select>
              <Button type="submit" size="lg" className="rounded-xl">
                Find Slots
              </Button>
            </form>

            <div className="flex flex-wrap gap-4 pt-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Timer className="h-4 w-4 text-primary" /> 8-min atomic slot hold
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-primary" /> Instant QR pass &amp; refunds
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Sport Category Chips */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 pt-8">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-xl font-bold">Browse by Sport</h2>
          <Link href="/explore" className="text-xs font-semibold text-primary hover:underline flex items-center gap-1">
            View all venues <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <div className="flex gap-2.5 overflow-x-auto pb-2 no-scrollbar">
          {sports.map((sport) => (
            <Link
              key={sport.id}
              href={`/explore?sport=${sport.slug}`}
              className="flex shrink-0 items-center gap-2 rounded-2xl border border-border bg-card px-4 py-2.5 text-sm font-semibold hover:border-primary hover:bg-primary/10 transition-all"
            >
              <span className="text-lg">{sport.emoji}</span>
              <span>{sport.name}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* Offers Strip */}
      {activeCoupons.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 sm:px-6 pt-8">
          <div className="grid gap-3 sm:grid-cols-3">
            {activeCoupons.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between rounded-2xl border border-primary/30 bg-primary/10 px-4 py-3"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-primary">
                    <TicketPercent className="h-4 w-4" /> CODE: {c.code}
                  </div>
                  <p className="text-xs font-medium text-foreground">{c.title}</p>
                </div>
                <Button asChild size="sm" variant="outline">
                  <Link href="/explore">Apply</Link>
                </Button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Nearby Venues */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 pt-10">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <MapPin className="h-5 w-5 text-primary" />
            <h2 className="font-display text-xl font-bold">
              Near You in {userCity}
            </h2>
          </div>
          <Link
            href={`/explore?city=${encodeURIComponent(userCity)}`}
            className="text-xs font-semibold text-primary hover:underline"
          >
            See all in {userCity}
          </Link>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {nearbyVenues.map((v) => (
            <VenueCard key={v.id} venue={v} canFavorite={user?.role === "USER"} />
          ))}
        </div>
      </section>

      {/* Top Rated & Popular */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 pt-10 pb-8">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-xl font-bold">Popular &amp; Top Rated Venues</h2>
          <Link href="/explore" className="text-xs font-semibold text-primary hover:underline">
            Explore all 10+ arenas
          </Link>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {topRatedVenues.map((v) => (
            <VenueCard key={v.id} venue={v} canFavorite={user?.role === "USER"} />
          ))}
        </div>
      </section>
    </PublicShell>
  );
}
