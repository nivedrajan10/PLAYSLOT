"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Building2,
  List,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Search,
  SlidersHorizontal,
  Trees,
} from "lucide-react";
import { PublicShell, type ShellUser } from "@/components/layout/public-shell";
import { VenueCard, type VenueCardData } from "@/components/home/venue-card";
import { LeafletMap } from "@/components/map/leaflet-map";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge, Skeleton } from "@/components/ui/badge";
import { toast } from "sonner";

const AMENITY_FILTERS = [
  { key: "parking", label: "Parking" },
  { key: "floodlights", label: "Floodlights" },
  { key: "washroom", label: "Washroom" },
  { key: "equipment_rental", label: "Rental Gear" },
  { key: "locker", label: "Lockers" },
  { key: "cafe", label: "Cafe" },
];

interface SportOption {
  id: string;
  name: string;
  slug: string;
  emoji: string;
}

interface VenueSearchResult extends VenueCardData {
  latitude: number;
  longitude: number;
  availableSlotsCount?: number;
}

function VenueDirectoryContent({ mode }: { mode: "paid" | "free" }) {
  const isFree = mode === "free";
  const sp = useSearchParams();
  const [user, setUser] = useState<ShellUser | null>(null);
  const [sports, setSports] = useState<SportOption[]>([]);
  const [availableCities, setAvailableCities] = useState<string[]>([]);
  const [venues, setVenues] = useState<VenueSearchResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<"list" | "map">("list");

  const [q, setQ] = useState(sp.get("q") ?? sp.get("place") ?? "");
  const [city, setCity] = useState(sp.get("city") ?? "");
  const [sport, setSport] = useState(sp.get("sport") ?? "");
  const [date, setDate] = useState(sp.get("date") ?? "");
  const [time, setTime] = useState(sp.get("time") ?? "");
  const [indoor, setIndoor] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [amenities, setAmenities] = useState<string[]>([]);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : { user: null }))
      .then((d) => setUser(d.user ?? null));
    fetch("/api/sports")
      .then((r) => r.json())
      .then((d) => setSports(d.sports ?? []));
  }, []);

  async function runSearch() {
    setLoading(true);
    const params = new URLSearchParams();
    if (isFree) params.set("freeOnly", "true");
    if (q) params.set("q", q);
    if (city) params.set("city", city);
    if (sport) params.set("sport", sport);
    if (date) params.set("date", date);
    if (time) params.set("time", time);
    if (indoor) params.set("indoor", indoor);
    if (!isFree && maxPrice) params.set("maxPrice", maxPrice);
    if (amenities.length > 0) params.set("amenities", amenities.join(","));
    if (coords) {
      params.set("lat", String(coords.lat));
      params.set("lng", String(coords.lng));
      params.set("radiusKm", "50");
    }

    const res = await fetch(`/api/venues?${params.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setVenues(data.venues ?? []);
      setAvailableCities(data.availableCities ?? []);
    }
    setLoading(false);
  }

  useEffect(() => {
    runSearch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, city, sport, date, time, indoor, maxPrice, amenities, coords]);

  function useNearMe() {
    if (!navigator.geolocation) {
      toast.error("Geolocation not supported");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCity("");
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        toast.success("Sorted by distance from your location");
      },
      () => {
        toast.error("Location permission denied");
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }

  const mapCenter = venues[0]
    ? { lat: venues[0].latitude, lng: venues[0].longitude }
    : { lat: 12.9716, lng: 77.5946 };

  return (
    <PublicShell user={user}>
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 space-y-6">
        {/* Section Switcher + Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-border bg-card p-1">
            <Link
              href="/explore"
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                !isFree
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Building2 className="h-3.5 w-3.5" />
              Paid Sports Centers
            </Link>
            <Link
              href="/free-grounds"
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                isFree
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Trees className="h-3.5 w-3.5" />
              Free Sports Grounds
            </Link>
          </div>
          {isFree && (
            <Badge variant="solid" className="text-xs px-3 py-1">
              ₹0 Free Community Booking Section
            </Badge>
          )}
        </div>

        {/* Title & View Toggle */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold">
              {isFree
                ? "Free Community Sports Grounds"
                : "Search Sports Centers & Availability"}
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground">
              {isFree
                ? "Only free-to-book public & community grounds appear here. Reserve your slot at ₹0 with zero payment."
                : "Search paid turfs and arenas by place, filter by sport, and check open slots for your preferred date and time."}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={useNearMe}>
              <LocateFixed className="h-4 w-4 text-primary" /> Near Me
            </Button>
            <div className="inline-flex rounded-xl border border-border p-1 bg-card">
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  viewMode === "list"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground"
                }`}
              >
                <List className="h-3.5 w-3.5" /> List
              </button>
              <button
                type="button"
                onClick={() => setViewMode("map")}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  viewMode === "map"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground"
                }`}
              >
                <MapIcon className="h-3.5 w-3.5" /> Map
              </button>
            </div>
          </div>
        </div>

        {/* Filters Bar */}
        <div className="rounded-2xl border border-border bg-card p-4 space-y-3">
          <div
            className={`grid gap-3 sm:grid-cols-2 ${
              isFree ? "lg:grid-cols-5" : "lg:grid-cols-6"
            }`}
          >
            <div className="lg:col-span-2 flex gap-2">
              <div className="relative flex-1">
                <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-3" />
                <Input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && runSearch()}
                  placeholder={
                    isFree
                      ? "Search free ground, place, city..."
                      : "Search place, city, area, or center..."
                  }
                  className="pl-9"
                />
              </div>
              <Button type="button" onClick={runSearch}>
                Search
              </Button>
            </div>

            <select
              value={sport}
              onChange={(e) => setSport(e.target.value)}
              aria-label="Filter by sport"
              className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
            >
              <option value="">All Sports</option>
              {sports.map((s) => (
                <option key={s.id} value={s.slug}>
                  {s.emoji} {s.name}
                </option>
              ))}
            </select>

            <Input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              aria-label="Check availability date"
            />

            <select
              value={time}
              onChange={(e) => setTime(e.target.value)}
              aria-label="Preferred time"
              className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
            >
              <option value="">Any Time</option>
              <option value="morning">Morning (6AM–12PM)</option>
              <option value="afternoon">Afternoon (12PM–5PM)</option>
              <option value="evening">Evening (5PM–11PM)</option>
              <option value="07:00">07:00 AM</option>
              <option value="18:00">06:00 PM</option>
              <option value="19:00">07:00 PM</option>
              <option value="20:00">08:00 PM</option>
            </select>

            {!isFree && (
              <select
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                aria-label="Max price"
                className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
              >
                <option value="">Any Price</option>
                <option value="800">Under ₹800</option>
                <option value="1500">Under ₹1,500</option>
                <option value="2200">Under ₹2,200</option>
              </select>
            )}
          </div>

          {availableCities.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground mr-1">
                <MapPin className="h-3.5 w-3.5 text-primary" /> Places:
              </span>
              <button
                type="button"
                onClick={() => setCity("")}
                className={`rounded-full border px-3 py-1 text-xs font-medium ${
                  city === ""
                    ? "border-primary bg-primary/15 text-primary"
                    : "border-border text-muted-foreground"
                }`}
              >
                All Places
              </button>
              {availableCities.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setCoords(null);
                    setCity(city === c ? "" : c);
                  }}
                  className={`rounded-full border px-3 py-1 text-xs font-medium ${
                    city === c
                      ? "border-primary bg-primary/15 text-primary"
                      : "border-border text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground mr-1">
                <SlidersHorizontal className="h-3.5 w-3.5" /> Amenities:
              </span>
              {AMENITY_FILTERS.map((am) => {
                const active = amenities.includes(am.key);
                return (
                  <button
                    key={am.key}
                    type="button"
                    onClick={() =>
                      setAmenities((prev) =>
                        active ? prev.filter((x) => x !== am.key) : [...prev, am.key]
                      )
                    }
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                      active
                        ? "border-primary bg-primary/15 text-primary"
                        : "border-border text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {am.label}
                  </button>
                );
              })}
            </div>

            <select
              value={indoor}
              onChange={(e) => setIndoor(e.target.value)}
              aria-label="Indoor or outdoor"
              className="h-8 rounded-lg border border-input bg-background px-2 text-xs"
            >
              <option value="">Indoor &amp; Outdoor</option>
              <option value="true">Indoor Only</option>
              <option value="false">Outdoor Only</option>
            </select>
          </div>
        </div>

        {/* Results */}
        {loading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-72 w-full" />
            ))}
          </div>
        ) : venues.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border p-12 text-center space-y-3">
            <p className="font-display text-lg font-bold">
              {isFree
                ? "No free booking grounds listed yet"
                : "No matching sports centers found"}
            </p>
            <p className="text-sm text-muted-foreground">
              {isFree
                ? "No free sports grounds matched your filters yet. Check back soon or browse paid sports centers."
                : "No sports centers matched your place/time filters yet. Try clearing filters or check Free Sports Grounds."}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setQ("");
                  setCity("");
                  setSport("");
                  setDate("");
                  setTime("");
                  setIndoor("");
                  setMaxPrice("");
                  setAmenities([]);
                  setCoords(null);
                }}
              >
                Reset All Filters
              </Button>
              <Button asChild>
                <Link href={isFree ? "/explore" : "/free-grounds"}>
                  {isFree ? "Browse Paid Centers" : "Browse Free Grounds"}
                </Link>
              </Button>
            </div>
          </div>
        ) : viewMode === "map" ? (
          <LeafletMap
            centerLat={mapCenter.lat}
            centerLng={mapCenter.lng}
            zoom={12}
            userLocation={coords}
            heightClass="h-[520px]"
            markers={venues.map((v) => ({
              id: v.id,
              title: v.name,
              subtitle: isFree
                ? `${v.city} • Free Booking`
                : `${v.city} • From ₹${v.minPrice}`,
              lat: v.latitude,
              lng: v.longitude,
              href: `/venues/${v.slug}`,
              isFree: Boolean(v.isFreeBooking),
            }))}
          />
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {venues.map((v) => (
              <div key={v.id} className="space-y-1.5">
                <VenueCard venue={v} canFavorite={user?.role === "USER"} />
                {typeof v.availableSlotsCount === "number" && (
                  <div className="px-1">
                    <Badge variant="default" className="text-[11px]">
                      {v.availableSlotsCount} open slot(s) on {date || "today"}
                    </Badge>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </PublicShell>
  );
}

export function VenueDirectory({ mode }: { mode: "paid" | "free" }) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <VenueDirectoryContent mode={mode} />
    </Suspense>
  );
}
