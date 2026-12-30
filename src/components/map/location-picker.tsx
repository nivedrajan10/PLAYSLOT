"use client";

import { useState } from "react";
import { LocateFixed, MapPin, Navigation, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { LeafletMap } from "@/components/map/leaflet-map";
import {
  getGoogleMapsDirectionsUrl,
  parseCoordinatesInput,
  roundCoord,
} from "@/lib/geo";

interface GeocodeSuggestion {
  displayName: string;
  city: string;
  lat: number;
  lng: number;
}

export function LocationPicker({
  lat,
  lng,
  defaultSearchHint = "",
  onChange,
  onSuggestCity,
  heightClass = "h-56",
}: {
  lat: number;
  lng: number;
  defaultSearchHint?: string;
  onChange: (newLat: number, newLng: number) => void;
  onSuggestCity?: (city: string) => void;
  heightClass?: string;
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [coordsInput, setCoordsInput] = useState("");
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [suggestions, setSuggestions] = useState<GeocodeSuggestion[]>([]);
  const [mapZoom, setMapZoom] = useState(13);

  async function handleSearchPlace(customQuery?: string) {
    const query = (customQuery ?? searchQuery).trim() || defaultSearchHint.trim();
    if (query.length < 2) {
      toast.info("Type a place, landmark, or address to locate on map");
      return;
    }

    const directCoords = parseCoordinatesInput(query);
    if (directCoords) {
      onChange(directCoords.lat, directCoords.lng);
      setMapZoom(17);
      setSuggestions([]);
      toast.success("Pinned exact coordinates on map");
      return;
    }

    setSearching(true);
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(query)}`);
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Location search failed");
        return;
      }
      const results: GeocodeSuggestion[] = data.results ?? [];
      if (results.length === 0) {
        toast.error("No matching place found. Try city + area name or paste a Google Maps link.");
        setSuggestions([]);
        return;
      }
      setSuggestions(results);
      const first = results[0];
      onChange(first.lat, first.lng);
      setMapZoom(16);
      if (first.city && onSuggestCity) {
        onSuggestCity(first.city);
      }
      toast.success("Moved pin to matched location — switch to Satellite & drag pin for exact ground");
    } finally {
      setSearching(false);
    }
  }

  function handleUseGps() {
    if (!navigator.geolocation) {
      toast.error("GPS geolocation is not supported in this browser");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const nextLat = roundCoord(pos.coords.latitude);
        const nextLng = roundCoord(pos.coords.longitude);
        onChange(nextLat, nextLng);
        setMapZoom(17);
        setSuggestions([]);
        toast.success("Pinned your high-accuracy GPS location");

        try {
          const res = await fetch(`/api/geocode?lat=${nextLat}&lng=${nextLng}`);
          if (res.ok) {
            const d = await res.json();
            if (d.result?.city && onSuggestCity) {
              onSuggestCity(d.result.city);
            }
          }
        } catch {
          // Optional reverse lookup failure does not block GPS pin
        } finally {
          setLocating(false);
        }
      },
      () => {
        setLocating(false);
        toast.error("Could not access GPS. Allow location permission or search address.");
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }

  function handlePasteCoords(val: string) {
    setCoordsInput(val);
    const parsed = parseCoordinatesInput(val);
    if (parsed) {
      onChange(parsed.lat, parsed.lng);
      setMapZoom(17);
      setSuggestions([]);
      toast.success("Updated pin from pasted coordinates / Google Maps link");
    }
  }

  return (
    <div className="space-y-2.5 rounded-xl border border-border bg-muted/30 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label className="text-xs font-bold flex items-center gap-1.5">
          <MapPin className="h-3.5 w-3.5 text-primary" />
          Exact Ground Map Pin ({lat.toFixed(6)}, {lng.toFixed(6)})
        </Label>
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleUseGps}
            disabled={locating}
            className="h-7 text-[11px]"
          >
            <LocateFixed className="h-3 w-3 text-primary" />
            {locating ? "Locating..." : "Use My GPS"}
          </Button>
          <a
            href={getGoogleMapsDirectionsUrl(lat, lng)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-background px-2 text-[11px] font-medium hover:text-primary"
          >
            <Navigation className="h-3 w-3 text-primary" /> Check Pin
          </a>
        </div>
      </div>

      {/* Search Address / Landmark */}
      <div className="flex gap-1.5">
        <div className="relative flex-1">
          <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-2.5" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleSearchPlace();
              }
            }}
            placeholder={
              defaultSearchHint
                ? `Search place or press Find (${defaultSearchHint})`
                : "Search area, stadium, or landmark..."
            }
            className="h-8 pl-8 text-xs"
          />
        </div>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={searching}
          onClick={() => handleSearchPlace()}
          className="h-8 text-xs"
        >
          {searching ? "Finding..." : "Find"}
        </Button>
      </div>

      {suggestions.length > 0 && (
        <div className="max-h-36 overflow-y-auto rounded-lg border border-border bg-background divide-y divide-border text-xs">
          {suggestions.map((s, idx) => (
            <button
              key={`${s.lat}-${s.lng}-${idx}`}
              type="button"
              onClick={() => {
                onChange(s.lat, s.lng);
                setMapZoom(17);
                if (s.city && onSuggestCity) onSuggestCity(s.city);
                setSuggestions([]);
              }}
              className="w-full px-2.5 py-1.5 text-left hover:bg-primary/10 transition flex items-start gap-1.5"
            >
              <MapPin className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
              <span className="line-clamp-2">{s.displayName}</span>
            </button>
          ))}
        </div>
      )}

      {/* Paste Google Maps Link / Coords */}
      <Input
        value={coordsInput}
        onChange={(e) => handlePasteCoords(e.target.value)}
        placeholder="Or paste Google Maps URL / coordinates (e.g. 10.5276, 76.2144)"
        className="h-8 text-xs"
      />

      <LeafletMap
        centerLat={lat}
        centerLng={lng}
        zoom={mapZoom}
        interactivePicker
        onPickLocation={(newLat, newLng) => onChange(newLat, newLng)}
        heightClass={heightClass}
      />

      <p className="text-[11px] text-muted-foreground">
        Tip: Switch to <strong>Satellite</strong> view and drag the green pin (or click) directly onto the ground or turf.
      </p>
    </div>
  );
}
