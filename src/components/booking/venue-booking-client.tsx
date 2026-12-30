"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Calendar,
  CheckCircle2,
  Clock,
  Flame,
  Heart,
  Lock,
  MapPin,
  Minus,
  Navigation,
  Plus,
  ShieldCheck,
  Star,
  TicketPercent,
} from "lucide-react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LeafletMap } from "@/components/map/leaflet-map";
import { BookingCalendar } from "@/components/booking/booking-calendar";
import { getGoogleMapsDirectionsUrl } from "@/lib/geo";
import {
  formatDurationLabel,
  formatInr,
  minutesToTime12,
  safeJsonParse,
} from "@/lib/utils";
import type { ComputedSlot } from "@/lib/slots/engine";

interface CourtItem {
  id: string;
  name: string;
  slotDurationMin: number;
  basePriceInr: number;
  capacity: number;
  isIndoor: boolean;
  surfaceType: string | null;
  sport: { id: string; name: string; slug: string; emoji: string; rules: string | null };
}

interface VenueDetailProps {
  venue: {
    id: string;
    name: string;
    slug: string;
    description: string;
    address: string;
    city: string;
    latitude: number;
    longitude: number;
    phone: string;
    photos: string;
    amenities: string;
    holidays: string;
    openingHours: string;
    rules: string | null;
    cancellationPolicy: string;
    isIndoor: boolean;
    isFreeBooking?: boolean;
    ratingAvg: number;
    reviewCount: number;
    courts: CourtItem[];
    reviews: { id: string; rating: number; comment: string; createdAt: string; user: { name: string } }[];
    coupons: { id: string; code: string; title: string }[];
  };
  initialDate: string;
  initialFavorite: boolean;
  isPlayerLoggedIn: boolean;
}

const DURATION_PRESETS = [30, 60, 90, 120, 180, 240];

export function VenueBookingClient({
  venue,
  initialDate,
  initialFavorite,
  isPlayerLoggedIn,
}: VenueDetailProps) {
  const router = useRouter();
  const photos = safeJsonParse<string[]>(venue.photos, []);
  const amenities = safeJsonParse<string[]>(venue.amenities, []);
  const holidays = useMemo(
    () => safeJsonParse<string[]>(venue.holidays, []),
    [venue.holidays]
  );
  const closedWeekdays = useMemo(() => {
    const hrs = safeJsonParse<Record<string, { closed?: boolean }>>(venue.openingHours, {});
    return Object.entries(hrs)
      .filter(([, val]) => val?.closed)
      .map(([k]) => Number(k));
  }, [venue.openingHours]);

  const sportsInVenue = useMemo(() => {
    const map = new Map<string, { slug: string; name: string; emoji: string }>();
    for (const c of venue.courts) {
      map.set(c.sport.slug, { slug: c.sport.slug, name: c.sport.name, emoji: c.sport.emoji });
    }
    return Array.from(map.values());
  }, [venue.courts]);

  const [selectedSportSlug, setSelectedSportSlug] = useState(sportsInVenue[0]?.slug ?? "");
  const courtsForSport = useMemo(
    () => venue.courts.filter((c) => c.sport.slug === selectedSportSlug),
    [venue.courts, selectedSportSlug]
  );

  const [selectedCourtId, setSelectedCourtId] = useState(venue.courts[0]?.id ?? "");
  const activeCourt = venue.courts.find((c) => c.id === selectedCourtId);

  const [selectedDate, setSelectedDate] = useState(initialDate);
  const [playDurationMin, setPlayDurationMin] = useState<number>(
    venue.courts[0]?.slotDurationMin || 60
  );
  const [selectedStartMinute, setSelectedStartMinute] = useState<number | null>(null);

  const [slots, setSlots] = useState<ComputedSlot[]>([]);
  const [stepMinutes, setStepMinutes] = useState(30);
  const [isHoliday, setIsHoliday] = useState(false);
  const [loadingSlots, setLoadingSlots] = useState(true);
  const [locking, setLocking] = useState(false);
  const [favorited, setFavorited] = useState(initialFavorite);

  useEffect(() => {
    if (!courtsForSport.some((c) => c.id === selectedCourtId)) {
      const nextCourt = courtsForSport[0];
      setSelectedCourtId(nextCourt?.id ?? "");
      setPlayDurationMin(nextCourt?.slotDurationMin || 60);
      setSelectedStartMinute(null);
    }
  }, [courtsForSport, selectedCourtId]);

  const blocksNeeded = Math.max(1, Math.round(playDurationMin / stepMinutes));

  const slotIndexByMinute = useMemo(() => {
    const map = new Map<number, number>();
    slots.forEach((s, idx) => map.set(s.startMinute, idx));
    return map;
  }, [slots]);

  function getWindowForStart(startMinute: number): {
    available: boolean;
    blocks: ComputedSlot[];
    totalPriceInr: number;
    hasPeak: boolean;
  } {
    const startIdx = slotIndexByMinute.get(startMinute);
    if (startIdx === undefined || startIdx + blocksNeeded > slots.length) {
      return { available: false, blocks: [], totalPriceInr: 0, hasPeak: false };
    }
    const blocks = slots.slice(startIdx, startIdx + blocksNeeded);
    // Ensure contiguous minutes (no gap) and all blocks available
    for (let i = 0; i < blocks.length; i++) {
      if (i > 0 && blocks[i].startMinute !== blocks[i - 1].endMinute) {
        return { available: false, blocks: [], totalPriceInr: 0, hasPeak: false };
      }
      if (blocks[i].status !== "AVAILABLE" && !blocks[i].lockedBySelf) {
        return { available: false, blocks, totalPriceInr: 0, hasPeak: false };
      }
    }
    const totalPriceInr = blocks.reduce((sum, b) => sum + b.priceInr, 0);
    const hasPeak = blocks.some((b) => b.isPeak);
    return { available: true, blocks, totalPriceInr, hasPeak };
  }

  async function fetchSlots(showSpinner = false) {
    if (!selectedCourtId) return;
    if (showSpinner) setLoadingSlots(true);
    const res = await fetch(
      `/api/slots/availability?courtId=${encodeURIComponent(selectedCourtId)}&date=${selectedDate}`,
      { cache: "no-store" }
    );
    if (res.ok) {
      const data = await res.json();
      setSlots(data.slots ?? []);
      setStepMinutes(data.stepMinutes ?? 30);
      setIsHoliday(Boolean(data.isHoliday));
    }
    setLoadingSlots(false);
  }

  useEffect(() => {
    fetchSlots(true);
    const interval = setInterval(() => fetchSlots(false), 5000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCourtId, selectedDate]);

  // Clear selected start time if duration change makes it invalid
  useEffect(() => {
    if (selectedStartMinute === null) return;
    if (!getWindowForStart(selectedStartMinute).available) {
      setSelectedStartMinute(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playDurationMin, slots]);

  const selectedWindow = useMemo(() => {
    if (selectedStartMinute === null) return null;
    const win = getWindowForStart(selectedStartMinute);
    if (!win.available) return null;
    return {
      startMinute: selectedStartMinute,
      endMinute: selectedStartMinute + blocksNeeded * stepMinutes,
      ...win,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedStartMinute, blocksNeeded, stepMinutes, slots]);

  const selectedMinuteSet = useMemo(() => {
    if (!selectedWindow) return new Set<number>();
    return new Set(selectedWindow.blocks.map((b) => b.startMinute));
  }, [selectedWindow]);

  async function handleLockAndProceed() {
    if (!isPlayerLoggedIn) {
      toast.info("Please sign in to book slots");
      router.push(`/login?next=/venues/${venue.slug}`);
      return;
    }
    if (!selectedWindow) return;

    setLocking(true);
    try {
      const res = await fetch("/api/slots/lock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courtId: selectedCourtId,
          slotDate: selectedDate,
          startMinutes: selectedWindow.blocks.map((b) => b.startMinute),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Slot unavailable");
        fetchSlots(false);
        return;
      }
      toast.success(
        `Locked ${formatDurationLabel(playDurationMin)} (${minutesToTime12(
          selectedWindow.startMinute
        )} – ${minutesToTime12(selectedWindow.endMinute)}) for ${data.lockMinutes} min!`
      );
      router.push(`/book/${data.lockGroupId}`);
    } finally {
      setLocking(false);
    }
  }

  async function toggleFavorite() {
    if (!isPlayerLoggedIn) {
      toast.info("Sign in as a player to save favorites");
      return;
    }
    const res = await fetch("/api/favorites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ venueId: venue.id }),
    });
    if (res.ok) {
      const data = await res.json();
      setFavorited(data.favorited);
      toast.success(data.favorited ? "Saved to favorites" : "Removed from favorites");
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 space-y-8">
      <div>
        <Link
          href={venue.isFreeBooking ? "/free-grounds" : "/explore"}
          className="text-xs font-semibold text-primary hover:underline"
        >
          &larr; Back to {venue.isFreeBooking ? "Free Sports Grounds" : "Sports Centers"}
        </Link>
      </div>

      {/* Gallery + Header */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2 relative h-64 sm:h-80 overflow-hidden rounded-2xl bg-muted">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={
              photos[0] ||
              "https://images.unsplash.com/photo-1575361204480-aadea25e6e68?auto=format&fit=crop&w=1200&q=80"
            }
            alt={venue.name}
            onError={(e) => {
              e.currentTarget.src = "/icons/icon-512.svg";
            }}
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
          <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between text-white">
            <div>
              <div className="flex items-center gap-2 mb-1">
                {venue.isFreeBooking && (
                  <Badge className="bg-emerald-500 text-white border-0 font-bold">
                    FREE GROUND • ₹0
                  </Badge>
                )}
                <Badge variant="solid">{venue.isIndoor ? "Indoor" : "Outdoor"}</Badge>
                <span className="inline-flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-0.5 text-xs font-semibold">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  {venue.ratingAvg > 0 ? venue.ratingAvg.toFixed(1) : "New"} ({venue.reviewCount})
                </span>
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold">{venue.name}</h1>
              <p className="text-xs sm:text-sm text-white/85 flex items-center gap-1 mt-0.5">
                <MapPin className="h-4 w-4 text-primary shrink-0" /> {venue.address}
              </p>
            </div>
            <Button
              size="icon"
              variant="secondary"
              onClick={toggleFavorite}
              aria-label="Toggle favorite"
              className="rounded-full shrink-0"
            >
              <Heart className={`h-4 w-4 ${favorited ? "fill-rose-500 text-rose-500" : ""}`} />
            </Button>
          </div>
        </div>

        <div className="space-y-3">
          <LeafletMap
            centerLat={venue.latitude}
            centerLng={venue.longitude}
            zoom={16}
            heightClass="h-52 lg:h-56"
            markers={[
              {
                id: venue.id,
                title: venue.name,
                subtitle: venue.address,
                lat: venue.latitude,
                lng: venue.longitude,
                isFree: Boolean(venue.isFreeBooking),
              },
            ]}
          />
          <div className="rounded-2xl border border-border bg-card p-3.5 text-xs space-y-2">
            <p className="font-semibold flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-primary" /> Cancellation Policy:{" "}
              <span className="text-primary">{venue.cancellationPolicy.replace(/_/g, " ")}</span>
            </p>
            <div className="flex items-center justify-between gap-2">
              <p className="text-muted-foreground">Contact: {venue.phone}</p>
              <a
                href={getGoogleMapsDirectionsUrl(venue.latitude, venue.longitude)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-primary hover:underline shrink-0"
              >
                <Navigation className="h-3.5 w-3.5" /> Get Directions
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Main Booking Section */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          {/* 1. Sport, Court & Monthly Calendar */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <span>1. Choose Sport, Court &amp; Date</span>
                <span className="text-xs font-normal text-primary flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-primary animate-pulse" /> Live Availability
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              {/* Sport Chips */}
              <div className="flex flex-wrap gap-2">
                {sportsInVenue.map((s) => (
                  <button
                    key={s.slug}
                    type="button"
                    onClick={() => {
                      setSelectedSportSlug(s.slug);
                      setSelectedStartMinute(null);
                    }}
                    className={`flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-sm font-semibold transition ${
                      selectedSportSlug === s.slug
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background hover:border-primary/50"
                    }`}
                  >
                    <span>{s.emoji}</span>
                    <span>{s.name}</span>
                  </button>
                ))}
              </div>

              {/* Courts */}
              <div className="grid gap-2 sm:grid-cols-2">
                {courtsForSport.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setSelectedCourtId(c.id);
                      setSelectedStartMinute(null);
                    }}
                    className={`text-left rounded-xl border p-3 transition ${
                      selectedCourtId === c.id
                        ? "border-primary bg-primary/10"
                        : "border-border hover:border-primary/40"
                    }`}
                  >
                    <p className="font-semibold text-sm">{c.name}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {c.surfaceType ?? "Standard"} &bull;{" "}
                      {venue.isFreeBooking || c.basePriceInr === 0
                        ? "Free Booking (₹0)"
                        : `${formatInr(c.basePriceInr)} per ${formatDurationLabel(
                            c.slotDurationMin
                          )}`}
                    </p>
                  </button>
                ))}
              </div>

              {/* Proper Interactive Month Calendar */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  Select Booking Date
                </p>
                <BookingCalendar
                  minDate={initialDate}
                  selectedDate={selectedDate}
                  onSelectDate={(d) => {
                    setSelectedDate(d);
                    setSelectedStartMinute(null);
                  }}
                  holidays={holidays}
                  closedWeekdays={closedWeekdays}
                />
              </div>
            </CardContent>
          </Card>

          {/* 2. Choose Play Duration & Start Time */}
          <Card>
            <CardHeader>
              <CardTitle>2. Choose Play Duration &amp; Start Time</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              {/* Duration Selector */}
              <div className="rounded-2xl border border-primary/30 bg-primary/5 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold">How long do you want to play?</p>
                    <p className="text-xs text-muted-foreground">
                      Pick a duration or adjust in 30-minute increments (up to 6 hours).
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      aria-label="Decrease play duration"
                      disabled={playDurationMin <= 30}
                      onClick={() => setPlayDurationMin((d) => Math.max(30, d - 30))}
                      className="h-8 w-8 rounded-lg"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </Button>
                    <span className="min-w-[72px] text-center font-display text-sm font-bold text-primary">
                      {formatDurationLabel(playDurationMin)}
                    </span>
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      aria-label="Increase play duration"
                      disabled={playDurationMin >= 360}
                      onClick={() => setPlayDurationMin((d) => Math.min(360, d + 30))}
                      className="h-8 w-8 rounded-lg"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {DURATION_PRESETS.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setPlayDurationMin(mins)}
                      className={`rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition ${
                        playDurationMin === mins
                          ? "border-primary bg-primary text-primary-foreground shadow-sm"
                          : "border-border bg-background hover:border-primary/50"
                      }`}
                    >
                      {formatDurationLabel(mins)}
                    </button>
                  ))}
                </div>
              </div>

              {/* Slot Legend */}
              <div className="flex flex-wrap gap-3 text-[11px] font-medium pt-1">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded border border-emerald-500 bg-emerald-500/15" /> Available
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded bg-primary" /> Selected Window
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded bg-amber-500/25 border border-amber-500" /> Peak Price
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded bg-orange-500/30 border border-orange-500" /> Held / Locked
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded bg-slate-500/30" /> Booked
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded bg-destructive/30" /> Blocked
                </span>
              </div>

              {/* Live Start-Time Grid */}
              {loadingSlots ? (
                <p className="text-sm text-muted-foreground py-6 text-center">
                  Loading live slots...
                </p>
              ) : isHoliday || slots.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                  Venue is closed on this date. Please pick another day on the calendar.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                  {slots.map((slot) => {
                    const isInsideSelected = selectedMinuteSet.has(slot.startMinute);
                    const isStart = selectedStartMinute === slot.startMinute;
                    const win = getWindowForStart(slot.startMinute);
                    const disabled = !win.available;

                    let styleClass =
                      "border-emerald-500/40 bg-emerald-500/5 hover:border-primary hover:bg-primary/15 text-foreground";
                    if (isInsideSelected) {
                      styleClass = isStart
                        ? "border-primary bg-primary text-primary-foreground shadow-md ring-2 ring-primary/30"
                        : "border-primary bg-primary/80 text-primary-foreground";
                    } else if (slot.status === "BOOKED") {
                      styleClass =
                        "border-border bg-muted/80 text-muted-foreground opacity-55 cursor-not-allowed line-through";
                    } else if (slot.status === "LOCKED") {
                      styleClass =
                        "border-orange-500/50 bg-orange-500/15 text-orange-600 dark:text-orange-300 cursor-not-allowed";
                    } else if (slot.status === "BLOCKED") {
                      styleClass =
                        "border-destructive/40 bg-destructive/10 text-destructive cursor-not-allowed";
                    } else if (slot.status === "PAST") {
                      styleClass =
                        "border-border bg-muted/40 text-muted-foreground opacity-40 cursor-not-allowed";
                    } else if (!win.available) {
                      styleClass =
                        "border-border bg-muted/50 text-muted-foreground opacity-55 cursor-not-allowed";
                    } else if (win.hasPeak) {
                      styleClass =
                        "border-amber-500/50 bg-amber-500/10 hover:border-amber-500 text-foreground";
                    }

                    return (
                      <motion.button
                        key={slot.startMinute}
                        type="button"
                        whileTap={disabled ? undefined : { scale: 0.96 }}
                        disabled={disabled}
                        onClick={() =>
                          setSelectedStartMinute((prev) =>
                            prev === slot.startMinute ? null : slot.startMinute
                          )
                        }
                        title={
                          win.available
                            ? `${slot.label} – ${minutesToTime12(
                                slot.startMinute + playDurationMin
                              )} (${formatDurationLabel(playDurationMin)}) • ${formatInr(
                                win.totalPriceInr
                              )}`
                            : slot.blockReason ?? slot.status
                        }
                        className={`relative flex flex-col items-start rounded-xl border p-2.5 text-left transition ${styleClass}`}
                      >
                        <div className="flex w-full items-center justify-between text-xs font-bold">
                          <span>{slot.label}</span>
                          {slot.status === "LOCKED" && <Lock className="h-3 w-3" />}
                          {win.available && win.hasPeak && !isInsideSelected && (
                            <Flame className="h-3 w-3 text-amber-500" />
                          )}
                          {isInsideSelected && <CheckCircle2 className="h-3.5 w-3.5" />}
                        </div>
                        <span className="text-[11px] opacity-85 mt-0.5">
                          {isInsideSelected
                            ? isStart
                              ? `Start • ${formatDurationLabel(playDurationMin)}`
                              : "Included"
                            : slot.status === "BOOKED"
                            ? "Booked"
                            : slot.status === "LOCKED"
                            ? slot.lockedBySelf
                              ? "Your Hold"
                              : "Locked"
                            : slot.status === "BLOCKED"
                            ? "Blocked"
                            : slot.status === "PAST"
                            ? "Elapsed"
                            : !win.available
                            ? `Needs ${formatDurationLabel(playDurationMin)}`
                            : venue.isFreeBooking || win.totalPriceInr === 0
                            ? "Free (₹0)"
                            : formatInr(win.totalPriceInr)}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Details, Amenities, Rules & Reviews */}
          <Card>
            <CardHeader>
              <CardTitle>About, Amenities &amp; Rules</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <p className="text-muted-foreground">{venue.description}</p>
              <div className="flex flex-wrap gap-2">
                {amenities.map((a) => (
                  <Badge key={a} variant="secondary" className="capitalize">
                    {a.replace("_", " ")}
                  </Badge>
                ))}
              </div>
              {(venue.rules || activeCourt?.sport.rules) && (
                <div className="rounded-xl bg-muted/60 p-3 text-xs space-y-1">
                  <p className="font-semibold">Venue &amp; Sport Rules</p>
                  <p className="text-muted-foreground">{venue.rules}</p>
                  {activeCourt?.sport.rules && (
                    <p className="text-muted-foreground">{activeCourt.sport.rules}</p>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Player Reviews ({venue.reviews.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {venue.reviews.length === 0 ? (
                <p className="text-sm text-muted-foreground">No reviews yet. Be the first after your match!</p>
              ) : (
                venue.reviews.map((r) => (
                  <div key={r.id} className="rounded-xl border border-border p-3.5 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-sm">{r.user.name}</span>
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-500">
                        <Star className="h-3.5 w-3.5 fill-amber-400" /> {r.rating}/5
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">{r.comment}</p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        {/* Sticky Booking Summary Sidebar */}
        <div className="space-y-4">
          <Card className="sticky top-20 border-primary/40">
            <CardHeader>
              <CardTitle>Booking Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="text-xs space-y-1 text-muted-foreground">
                <p className="flex items-center gap-1.5 text-foreground font-semibold">
                  <Calendar className="h-4 w-4 text-primary" /> {selectedDate}
                </p>
                <p className="flex items-center gap-1.5">
                  <Clock className="h-4 w-4 text-primary" /> {activeCourt?.name ?? "Select a court"} &bull;{" "}
                  {formatDurationLabel(playDurationMin)}
                </p>
              </div>

              {!selectedWindow ? (
                <div className="rounded-xl bg-muted/60 p-4 text-xs text-muted-foreground text-center">
                  Pick a date on the calendar, choose how long you want to play, and tap a start time.
                </div>
              ) : (
                <div className="space-y-2 border-t border-border pt-3">
                  <div className="flex justify-between text-xs font-medium">
                    <span>
                      {minutesToTime12(selectedWindow.startMinute)} –{" "}
                      {minutesToTime12(selectedWindow.endMinute)}
                    </span>
                    <span className="text-primary font-semibold">
                      {formatDurationLabel(playDurationMin)}
                    </span>
                  </div>
                  <div className="flex justify-between font-display text-base font-bold border-t border-border pt-2">
                    <span>{venue.isFreeBooking ? "Booking Fee" : "Slot Subtotal"}</span>
                    <span className="text-primary">
                      {venue.isFreeBooking || selectedWindow.totalPriceInr === 0
                        ? "Free (₹0)"
                        : formatInr(selectedWindow.totalPriceInr)}
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    {venue.isFreeBooking
                      ? "No payment required. Held exclusively for 8 minutes while you confirm."
                      : "Apply promo codes & view GST on the next step. Held exclusively for 8 minutes."}
                  </p>
                </div>
              )}

              <Button
                className="w-full"
                size="lg"
                disabled={!selectedWindow || locking}
                onClick={handleLockAndProceed}
              >
                {locking
                  ? "Locking Time..."
                  : selectedWindow
                  ? venue.isFreeBooking
                    ? `Reserve ${formatDurationLabel(playDurationMin)} (Free)`
                    : `Lock ${formatDurationLabel(playDurationMin)} & Pay`
                  : "Select Start Time"}
              </Button>

              {!venue.isFreeBooking && venue.coupons.length > 0 && (
                <div className="rounded-xl border border-primary/30 bg-primary/10 p-3 text-xs space-y-1">
                  <p className="font-bold text-primary flex items-center gap-1">
                    <TicketPercent className="h-3.5 w-3.5" /> Available Venue Offer
                  </p>
                  {venue.coupons.map((c) => (
                    <p key={c.id}>
                      Use <strong>{c.code}</strong> — {c.title}
                    </p>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
