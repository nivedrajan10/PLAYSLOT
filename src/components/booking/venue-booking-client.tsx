"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Calendar,
  CheckCircle2,
  Clock,
  Flame,
  Heart,
  Lock,
  MapPin,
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
import { formatInr, safeJsonParse } from "@/lib/utils";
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
    rules: string | null;
    cancellationPolicy: string;
    isIndoor: boolean;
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

function nextNDates(startIso: string, count: number): { iso: string; label: string; day: string }[] {
  const base = new Date(`${startIso}T00:00:00Z`);
  const list = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(base);
    d.setUTCDate(base.getUTCDate() + i);
    const iso = d.toISOString().slice(0, 10);
    const day = d.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
    const label = d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
    list.push({ iso, label, day });
  }
  return list;
}

export function VenueBookingClient({
  venue,
  initialDate,
  initialFavorite,
  isPlayerLoggedIn,
}: VenueDetailProps) {
  const router = useRouter();
  const photos = safeJsonParse<string[]>(venue.photos, []);
  const amenities = safeJsonParse<string[]>(venue.amenities, []);
  const dates = useMemo(() => nextNDates(initialDate, 7), [initialDate]);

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
  const [selectedDate, setSelectedDate] = useState(initialDate);
  const [slots, setSlots] = useState<ComputedSlot[]>([]);
  const [isHoliday, setIsHoliday] = useState(false);
  const [selectedMinutes, setSelectedMinutes] = useState<number[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(true);
  const [locking, setLocking] = useState(false);
  const [favorited, setFavorited] = useState(initialFavorite);

  useEffect(() => {
    if (!courtsForSport.some((c) => c.id === selectedCourtId)) {
      setSelectedCourtId(courtsForSport[0]?.id ?? "");
      setSelectedMinutes([]);
    }
  }, [courtsForSport, selectedCourtId]);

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
      setIsHoliday(Boolean(data.isHoliday));
      // Prune selected minutes that are no longer available
      setSelectedMinutes((prev) =>
        prev.filter((m) => {
          const found = (data.slots as ComputedSlot[]).find((s) => s.startMinute === m);
          return found && (found.status === "AVAILABLE" || found.lockedBySelf);
        })
      );
    }
    setLoadingSlots(false);
  }

  useEffect(() => {
    fetchSlots(true);
    const interval = setInterval(() => fetchSlots(false), 5000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCourtId, selectedDate]);

  function toggleSlot(slot: ComputedSlot) {
    if (slot.status !== "AVAILABLE" && !slot.lockedBySelf) return;
    setSelectedMinutes((prev) =>
      prev.includes(slot.startMinute)
        ? prev.filter((m) => m !== slot.startMinute)
        : prev.length >= 4
        ? (toast.warning("Maximum 4 slots per booking"), prev)
        : [...prev, slot.startMinute].sort((a, b) => a - b)
    );
  }

  const selectedSlotObjects = slots.filter((s) => selectedMinutes.includes(s.startMinute));
  const selectedTotal = selectedSlotObjects.reduce((sum, s) => sum + s.priceInr, 0);

  async function handleLockAndProceed() {
    if (!isPlayerLoggedIn) {
      toast.info("Please sign in as a player to lock slots");
      router.push(`/login?next=/venues/${venue.slug}`);
      return;
    }
    if (selectedMinutes.length === 0) return;

    setLocking(true);
    try {
      const res = await fetch("/api/slots/lock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courtId: selectedCourtId,
          slotDate: selectedDate,
          startMinutes: selectedMinutes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Slot unavailable");
        fetchSlots(false);
        return;
      }
      toast.success(`Slots locked for ${data.lockMinutes} minutes!`);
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

  const activeCourt = venue.courts.find((c) => c.id === selectedCourtId);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 space-y-8">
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
            zoom={14}
            heightClass="h-52 lg:h-56"
            markers={[
              {
                id: venue.id,
                title: venue.name,
                subtitle: venue.address,
                lat: venue.latitude,
                lng: venue.longitude,
              },
            ]}
          />
          <div className="rounded-2xl border border-border bg-card p-3.5 text-xs space-y-1">
            <p className="font-semibold flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-primary" /> Cancellation Policy:{" "}
              <span className="text-primary">{venue.cancellationPolicy.replace(/_/g, " ")}</span>
            </p>
            <p className="text-muted-foreground">Contact: {venue.phone}</p>
          </div>
        </div>
      </div>

      {/* Main Booking Section */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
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
                      setSelectedMinutes([]);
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
                      setSelectedMinutes([]);
                    }}
                    className={`text-left rounded-xl border p-3 transition ${
                      selectedCourtId === c.id
                        ? "border-primary bg-primary/10"
                        : "border-border hover:border-primary/40"
                    }`}
                  >
                    <p className="font-semibold text-sm">{c.name}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {c.surfaceType ?? "Standard"} &bull; {c.slotDurationMin}m &bull; Base{" "}
                      {formatInr(c.basePriceInr)}
                    </p>
                  </button>
                ))}
              </div>

              {/* Date Ribbon */}
              <div className="flex gap-2 overflow-x-auto pb-1">
                {dates.map((d) => (
                  <button
                    key={d.iso}
                    type="button"
                    onClick={() => {
                      setSelectedDate(d.iso);
                      setSelectedMinutes([]);
                    }}
                    className={`flex shrink-0 flex-col items-center rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                      selectedDate === d.iso
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background hover:border-primary/50"
                    }`}
                  >
                    <span className="opacity-80">{d.day}</span>
                    <span className="text-sm font-bold">{d.label}</span>
                  </button>
                ))}
              </div>

              {/* Slot Legend */}
              <div className="flex flex-wrap gap-3 text-[11px] font-medium pt-1">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded border border-emerald-500 bg-emerald-500/15" /> Available
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded bg-primary" /> Selected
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

              {/* Live Slot Grid */}
              {loadingSlots ? (
                <p className="text-sm text-muted-foreground py-6 text-center">
                  Loading live slots...
                </p>
              ) : isHoliday || slots.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                  Venue is closed on this date. Please select another day.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                  {slots.map((slot) => {
                    const isSelected = selectedMinutes.includes(slot.startMinute);
                    const disabled =
                      slot.status === "BOOKED" ||
                      slot.status === "BLOCKED" ||
                      slot.status === "PAST" ||
                      (slot.status === "LOCKED" && !slot.lockedBySelf);

                    let styleClass =
                      "border-emerald-500/40 bg-emerald-500/5 hover:border-primary hover:bg-primary/15 text-foreground";
                    if (isSelected) {
                      styleClass =
                        "border-primary bg-primary text-primary-foreground shadow-md ring-2 ring-primary/30";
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
                    } else if (slot.isPeak) {
                      styleClass =
                        "border-amber-500/50 bg-amber-500/10 hover:border-amber-500 text-foreground";
                    }

                    return (
                      <motion.button
                        key={slot.startMinute}
                        type="button"
                        whileTap={disabled ? undefined : { scale: 0.96 }}
                        disabled={disabled}
                        onClick={() => toggleSlot(slot)}
                        title={slot.blockReason ?? slot.ruleName ?? slot.status}
                        className={`relative flex flex-col items-start rounded-xl border p-2.5 text-left transition ${styleClass}`}
                      >
                        <div className="flex w-full items-center justify-between text-xs font-bold">
                          <span>{slot.label}</span>
                          {slot.status === "LOCKED" && <Lock className="h-3 w-3" />}
                          {slot.isPeak && slot.status === "AVAILABLE" && !isSelected && (
                            <Flame className="h-3 w-3 text-amber-500" />
                          )}
                          {isSelected && <CheckCircle2 className="h-3.5 w-3.5" />}
                        </div>
                        <span className="text-[11px] opacity-85 mt-0.5">
                          {slot.status === "BOOKED"
                            ? "Booked"
                            : slot.status === "LOCKED"
                            ? slot.lockedBySelf
                              ? "Your Hold"
                              : "Locked"
                            : slot.status === "BLOCKED"
                            ? "Blocked"
                            : slot.status === "PAST"
                            ? "Elapsed"
                            : formatInr(slot.priceInr)}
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
                  <Clock className="h-4 w-4 text-primary" /> {activeCourt?.name ?? "Select a court"}
                </p>
              </div>

              {selectedSlotObjects.length === 0 ? (
                <div className="rounded-xl bg-muted/60 p-4 text-xs text-muted-foreground text-center">
                  Tap one or more green slots on the grid to lock your pitch.
                </div>
              ) : (
                <div className="space-y-2 border-t border-border pt-3">
                  {selectedSlotObjects.map((s) => (
                    <div key={s.startMinute} className="flex justify-between text-xs">
                      <span>
                        {s.label} – {s.endLabel}
                      </span>
                      <span className="font-semibold">{formatInr(s.priceInr)}</span>
                    </div>
                  ))}
                  <div className="flex justify-between font-display text-base font-bold border-t border-border pt-2">
                    <span>Slot Subtotal</span>
                    <span className="text-primary">{formatInr(selectedTotal)}</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Apply promo codes &amp; view GST on the next step. Slots are held exclusively for 8 minutes.
                  </p>
                </div>
              )}

              <Button
                className="w-full"
                size="lg"
                disabled={selectedSlotObjects.length === 0 || locking}
                onClick={handleLockAndProceed}
              >
                {locking
                  ? "Locking Slots..."
                  : selectedSlotObjects.length > 0
                  ? `Lock ${selectedSlotObjects.length} Slot(s) & Pay`
                  : "Select Slot(s)"}
              </Button>

              {venue.coupons.length > 0 && (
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
