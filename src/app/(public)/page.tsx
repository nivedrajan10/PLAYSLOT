import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth/session";
import { PublicShell } from "@/components/layout/public-shell";
import { VenueCard, type VenueCardData } from "@/components/home/venue-card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  ArrowRight,
  CalendarCheck,
  Clock,
  Lock,
  MapPin,
  QrCode,
  Search,
  ShieldCheck,
  Sparkles,
  Timer,
  Trees,
} from "lucide-react";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getSessionUser();

  const [sports, venuesRaw, freeGroundsCount, unreadCount, favoriteRows] = await Promise.all([
    prisma.sport.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    }),
    prisma.venue.findMany({
      where: { status: "APPROVED", isFreeBooking: false },
      include: {
        courts: {
          where: { isActive: true },
          include: { sport: true },
        },
      },
      orderBy: [{ ratingAvg: "desc" }, { createdAt: "desc" }],
      take: 12,
    }),
    prisma.venue.count({
      where: { status: "APPROVED", isFreeBooking: true },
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
      isFreeBooking: v.isFreeBooking,
      ratingAvg: v.ratingAvg,
      reviewCount: v.reviewCount,
      minPrice: minPrice === Infinity ? 500 : minPrice,
      sports: Array.from(sportMap.values()),
      isFavorited: favSet.has(v.id),
    };
  });

  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <PublicShell user={user} unreadNotifications={unreadCount}>
      {/* Hero Banner */}
      <section className="relative overflow-hidden border-b border-border/60 bg-gradient-to-br from-background via-background to-primary/15">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-12 sm:py-20">
          <div className="grid gap-10 lg:grid-cols-12 items-center">
            <div className="lg:col-span-8 space-y-6">
              <Badge className="gap-1.5 px-3 py-1 text-xs">
                <Sparkles className="h-3.5 w-3.5" /> Live Slot Locking &bull; Zero Double-Bookings
              </Badge>
              <h1 className="font-display text-4xl sm:text-6xl font-extrabold tracking-tight leading-[1.08]">
                Find Your Turf. <span className="text-primary">Lock Your Slot.</span> Play Today.
              </h1>
              <p className="text-base sm:text-lg text-muted-foreground max-w-2xl">
                Search sports centers by place, check real-time court availability by date and time, and reserve your slot with instant QR pass verification.
              </p>

              {/* Quick Search by Place, Date & Time */}
              <form
                action="/explore"
                className="flex flex-col sm:flex-row gap-2.5 rounded-2xl border border-border bg-card p-2.5 shadow-xl max-w-3xl"
              >
                <div className="flex flex-1 items-center gap-2 px-3">
                  <MapPin className="h-4 w-4 text-primary shrink-0" />
                  <input
                    name="q"
                    placeholder="Search by place, city, area, or center..."
                    className="w-full bg-transparent py-2 text-sm outline-none placeholder:text-muted-foreground"
                  />
                </div>
                <input
                  type="date"
                  name="date"
                  defaultValue={todayIso}
                  aria-label="Date"
                  className="rounded-xl border border-border bg-background px-3 py-2 text-sm font-medium"
                />
                <select
                  name="time"
                  defaultValue=""
                  aria-label="Preferred time"
                  className="rounded-xl border border-border bg-background px-3 py-2 text-sm font-medium"
                >
                  <option value="">Any Time</option>
                  <option value="morning">Morning (6AM–12PM)</option>
                  <option value="afternoon">Afternoon (12PM–5PM)</option>
                  <option value="evening">Evening (5PM–11PM)</option>
                </select>
                <Button type="submit" size="lg" className="rounded-xl">
                  <Search className="h-4 w-4" /> Check Slots
                </Button>
              </form>

              <div className="flex flex-wrap gap-5 pt-1 text-xs font-medium text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <Timer className="h-4 w-4 text-primary" /> 8-min atomic slot hold
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-primary" /> Instant QR pass &amp; refunds
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="h-4 w-4 text-primary" /> Transactional double-booking guard
                </span>
              </div>
            </div>

            <div className="hidden lg:block lg:col-span-4">
              <div className="rounded-3xl border border-primary/30 bg-card/80 p-6 shadow-2xl space-y-4 backdrop-blur">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-primary">
                    Live Platform Capabilities
                  </span>
                  <span className="h-2.5 w-2.5 rounded-full bg-primary animate-pulse" />
                </div>
                <div className="space-y-3">
                  <div className="rounded-2xl bg-background/80 border border-border p-3.5">
                    <p className="text-xs font-semibold text-muted-foreground">Supported Sports</p>
                    <p className="font-display text-2xl font-extrabold mt-0.5">{sports.length} Categories</p>
                  </div>
                  <div className="rounded-2xl bg-background/80 border border-border p-3.5">
                    <p className="text-xs font-semibold text-muted-foreground">Live Sports Centers</p>
                    <p className="font-display text-2xl font-extrabold text-primary mt-0.5">
                      {venueCards.length} Active
                    </p>
                  </div>
                  <div className="rounded-2xl bg-background/80 border border-border p-3.5">
                    <p className="text-xs font-semibold text-muted-foreground">Slot Lock Window</p>
                    <p className="font-display text-2xl font-extrabold mt-0.5">8 Minutes Hold</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Sport Category Chips */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 pt-10">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-xl sm:text-2xl font-bold">Explore by Sport</h2>
          <Link href="/explore" className="text-xs font-semibold text-primary hover:underline flex items-center gap-1">
            Search all centers <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <div className="grid gap-3 grid-cols-2 sm:grid-cols-4 lg:grid-cols-8">
          {sports.map((sport) => (
            <Link
              key={sport.id}
              href={`/explore?sport=${sport.slug}`}
              className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-border bg-card p-4 text-center hover:border-primary hover:bg-primary/10 transition-all"
            >
              <span className="text-2xl">{sport.emoji}</span>
              <span className="text-xs font-bold">{sport.name}</span>
              <span className="text-[10px] text-muted-foreground">{sport.defaultDurationMin}m slots</span>
            </Link>
          ))}
        </div>
      </section>

      {/* Separate Section Callout: Free Community Sports Grounds */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 pt-10">
        <div className="rounded-3xl border border-primary/35 bg-gradient-to-r from-primary/15 via-primary/5 to-card p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <Badge className="gap-1.5">
              <Trees className="h-3.5 w-3.5" /> Separate Free Booking Section &bull; ₹0
            </Badge>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold">
              Free Community Sports Grounds
            </h2>
            <p className="text-sm text-muted-foreground">
              Looking for shared public grounds with zero booking fee? Browse our dedicated Free Grounds section—only free grounds appear there, with the same calendar, duration picker, and double-booking guard.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <div className="rounded-2xl border border-border bg-background/80 px-4 py-2.5 text-center">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Live Free Grounds
              </p>
              <p className="font-display text-xl font-extrabold text-primary">
                {freeGroundsCount} Available
              </p>
            </div>
            <Button asChild size="lg" className="rounded-xl">
              <Link href="/free-grounds">
                <Trees className="h-4 w-4" />
                Open Free Grounds
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Sports Centers */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 pt-12">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-xl sm:text-2xl font-bold">Available Sports Centers</h2>
          <Link href="/explore" className="text-xs font-semibold text-primary hover:underline">
            Filter by place &amp; time
          </Link>
        </div>

        {venueCards.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-card/60 p-10 text-center space-y-3">
            <MapPin className="h-10 w-10 text-primary mx-auto" />
            <h3 className="font-display text-lg font-bold">No sports centers listed yet</h3>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              New sports centers and live court slots are added regularly. Check back soon or explore available sports above.
            </p>
            <div className="flex justify-center gap-2 pt-1">
              <Button asChild size="sm">
                <Link href="/explore">Explore Sports</Link>
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {venueCards.map((v) => (
              <VenueCard key={v.id} venue={v} canFavorite={user?.role === "USER"} />
            ))}
          </div>
        )}
      </section>

      {/* How PlaySlot Works */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 pt-14 pb-8">
        <div className="mb-6">
          <h2 className="font-display text-xl sm:text-2xl font-bold">How PlaySlot Works</h2>
          <p className="text-sm text-muted-foreground">
            Built for players looking for open courts and sports center owners managing multi-court schedules.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-border bg-card p-5 space-y-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <MapPin className="h-5 w-5" />
            </div>
            <h3 className="font-display text-base font-bold">1. Search by Place &amp; Time</h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Filter sports centers by city, locality, sport, date, and preferred time window or view pins on the interactive map.
            </p>
          </div>
          <div className="rounded-2xl border border-border bg-card p-5 space-y-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <Clock className="h-5 w-5" />
            </div>
            <h3 className="font-display text-base font-bold">2. Lock Slots Atomically</h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Pick available 30, 60, or 90-minute slots from the live grid. Your selection is held exclusively for 8 minutes while you check out.
            </p>
          </div>
          <div className="rounded-2xl border border-border bg-card p-5 space-y-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <QrCode className="h-5 w-5" />
            </div>
            <h3 className="font-display text-base font-bold">3. Pay &amp; Play with QR Pass</h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Receive an instant QR check-in pass, split match costs with teammates, or reschedule/cancel per venue policy.
            </p>
          </div>
        </div>
        <div className="mt-6 rounded-2xl border border-primary/25 bg-primary/5 p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <CalendarCheck className="h-6 w-6 text-primary shrink-0" />
            <div>
              <p className="font-display font-bold text-sm">Ready for your next match?</p>
              <p className="text-xs text-muted-foreground">
                Create a free player account to lock slots, manage bookings, and split costs with friends.
              </p>
            </div>
          </div>
          <Button asChild size="sm">
            <Link href="/signup">Create Player Account</Link>
          </Button>
        </div>
      </section>
    </PublicShell>
  );
}
