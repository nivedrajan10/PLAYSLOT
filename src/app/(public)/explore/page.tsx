"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { List, LocateFixed, Map as MapIcon, Search, SlidersHorizontal } from "lucide-react";
import { PublicShell, type ShellUser } from "@/components/layout/public-shell";
import { VenueCard, type VenueCardData } from "@/components/home/venue-card";
import { LeafletMap } from "@/components/map/leaflet-map";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/badge";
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
}

function ExploreContent() {
  const sp = useSearchParams();
  const [user, setUser] = useState<ShellUser | null>(null);
  const [sports, setSports] = useState<SportOption[]>([]);
  const [venues, setVenues] = useState<VenueSearchResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<"list" | "map">("list");

  const [q, setQ] = useState(sp.get("q") ?? "");
  const [city, setCity] = useState(sp.get("city") ?? "");
  const [sport, setSport] = useState(sp.get("sport") ?? "");
  const [indoor, setIndoor] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [minRating, setMinRating] = useState("");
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
    if (q) params.set("q", q);
    if (city) params.set("city", city);
    if (sport) params.set("sport", sport);
    if (indoor) params.set("indoor", indoor);
    if (maxPrice) params.set("maxPrice", maxPrice);
    if (minRating) params.set("minRating", minRating);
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
    }
    setLoading(false);
  }

  useEffect(() => {
    runSearch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city, sport, indoor, maxPrice, minRating, amenities, coords]);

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
        // Fallback Bengaluru center if permission declined in browser
        setCoords({ lat: 12.9716, lng: 77.5946 });
        toast.info("Using Bengaluru center coordinates for demo proximity");
      }
    );
  }

  const mapCenter = venues[0]
    ? { lat: venues[0].latitude, lng: venues[0].longitude }
    : { lat: 12.9716, lng: 77.5946 };

  return (
    <PublicShell user={user}>
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 space-y-6">
        {/* Search & View Toggle */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold">
              Explore Sports Venues
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Filter by sport, locality, price, rating, and amenities.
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
                  viewMode === "list" ? "bg-primary text-primary-foreground" : "text-muted-foreground"
                }`}
              >
                <List className="h-3.5 w-3.5" /> List
              </button>
              <button
                type="button"
                onClick={() => setViewMode("map")}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  viewMode === "map" ? "bg-primary text-primary-foreground" : "text-muted-foreground"
                }`}
              >
                <MapIcon className="h-3.5 w-3.5" /> Map
              </button>
            </div>
          </div>
        </div>

        {/* Filters Bar */}
        <div className="rounded-2xl border border-border bg-card p-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <div className="lg:col-span-2 flex gap-2">
              <div className="relative flex-1">
                <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-3" />
                <Input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && runSearch()}
                  placeholder="Venue name or area..."
                  className="pl-9"
                />
              </div>
              <Button type="button" onClick={runSearch}>Go</Button>
            </div>

            <select
              value={city}
              onChange={(e) => {
                setCoords(null);
                setCity(e.target.value);
              }}
              aria-label="Filter by city"
              className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
            >
              <option value="">All Cities</option>
              <option value="Bengaluru">Bengaluru</option>
              <option value="Mumbai">Mumbai</option>
              <option value="Delhi NCR">Delhi NCR</option>
            </select>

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

            <select
              value={indoor}
              onChange={(e) => setIndoor(e.target.value)}
              aria-label="Indoor or outdoor"
              className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
            >
              <option value="">Indoor &amp; Outdoor</option>
              <option value="true">Indoor Only</option>
              <option value="false">Outdoor Only</option>
            </select>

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
          </div>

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
              value={minRating}
              onChange={(e) => setMinRating(e.target.value)}
              aria-label="Minimum rating"
              className="h-8 rounded-lg border border-input bg-background px-2 text-xs"
            >
              <option value="">Any Rating</option>
              <option value="4">4.0+ ★</option>
              <option value="4.5">4.5+ ★</option>
            </select>
          </div>
        </div>

        {/* Results */}
        {loading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <Skeleton key={i} className="h-72 w-full" />
            ))}
          </div>
        ) : venues.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border p-12 text-center space-y-3">
            <p className="font-display text-lg font-bold">No venues match those filters</p>
            <p className="text-sm text-muted-foreground">
              Try clearing some amenity or price filters to view more venues.
            </p>
            <Button
              variant="outline"
              onClick={() => {
                setQ("");
                setCity("");
                setSport("");
                setIndoor("");
                setMaxPrice("");
                setMinRating("");
                setAmenities([]);
                setCoords(null);
              }}
            >
              Reset All Filters
            </Button>
          </div>
        ) : viewMode === "map" ? (
          <LeafletMap
            centerLat={mapCenter.lat}
            centerLng={mapCenter.lng}
            zoom={11}
            heightClass="h-[520px]"
            markers={venues.map((v) => ({
              id: v.id,
              title: v.name,
              subtitle: `${v.city} • From ₹${v.minPrice}`,
              lat: v.latitude,
              lng: v.longitude,
              href: `/venues/${v.slug}`,
            }))}
          />
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {venues.map((v) => (
              <VenueCard key={v.id} venue={v} canFavorite={user?.role === "USER"} />
            ))}
          </div>
        )}
      </div>
    </PublicShell>
  );
}

export default function ExplorePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <ExploreContent />
    </Suspense>
  );
}
