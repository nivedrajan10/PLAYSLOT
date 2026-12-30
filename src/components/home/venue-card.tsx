"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Heart, MapPin, Star, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatInr, safeJsonParse } from "@/lib/utils";
import { useState } from "react";
import { toast } from "sonner";

export interface VenueCardData {
  id: string;
  name: string;
  slug: string;
  city: string;
  address: string;
  photos: string;
  amenities: string;
  isIndoor: boolean;
  ratingAvg: number;
  reviewCount: number;
  distanceKm?: number | null;
  minPrice?: number;
  isFreeBooking?: boolean;
  sports: { name: string; emoji: string; slug: string }[];
  isFavorited?: boolean;
}

export function VenueCard({
  venue,
  canFavorite = false,
}: {
  venue: VenueCardData;
  canFavorite?: boolean;
}) {
  const photos = safeJsonParse<string[]>(venue.photos, []);
  const cover =
    photos[0] ||
    "https://images.unsplash.com/photo-1575361204480-aadea25e6e68?auto=format&fit=crop&w=1000&q=80";
  const [favorited, setFavorited] = useState(Boolean(venue.isFavorited));

  async function toggleFavorite(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (!canFavorite) {
      toast.info("Sign in as a player to save favorites");
      return;
    }
    const next = !favorited;
    setFavorited(next);
    const res = await fetch("/api/favorites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ venueId: venue.id }),
    });
    if (!res.ok) {
      setFavorited(!next);
      toast.error("Could not update favorites");
    } else {
      toast.success(next ? "Added to saved venues" : "Removed from saved venues");
    }
  }

  return (
    <motion.div
      whileHover={{ y: -4 }}
      transition={{ duration: 0.18 }}
      className="group relative overflow-hidden rounded-2xl border border-border bg-card shadow-sm hover:shadow-lg hover:border-primary/40 transition-all"
    >
      <Link href={`/venues/${venue.slug}`} className="block">
        <div className="relative h-44 w-full overflow-hidden bg-muted">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={cover}
            alt={venue.name}
            onError={(e) => {
              e.currentTarget.src = "/icons/icon-512.svg";
            }}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />

          <div className="absolute top-3 left-3 flex items-center gap-1.5">
            {venue.isFreeBooking && (
              <Badge className="bg-emerald-500 text-white border-0 text-[11px] font-bold">
                FREE GROUND
              </Badge>
            )}
            <Badge variant="solid" className="text-[11px]">
              {venue.isIndoor ? "Indoor" : "Outdoor"}
            </Badge>
            {venue.distanceKm != null && (
              <Badge className="bg-black/60 text-white border-0 backdrop-blur-sm text-[11px]">
                {venue.distanceKm} km
              </Badge>
            )}
          </div>

          <button
            type="button"
            onClick={toggleFavorite}
            aria-label={favorited ? "Remove from favorites" : "Add to favorites"}
            className="absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm hover:bg-black/75 transition"
          >
            <Heart
              className={`h-4 w-4 ${favorited ? "fill-rose-500 text-rose-500" : ""}`}
            />
          </button>

          <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between text-white">
            <div>
              <h3 className="font-display text-base font-bold leading-tight line-clamp-1">
                {venue.name}
              </h3>
              <p className="text-xs text-white/80 flex items-center gap-1 mt-0.5 line-clamp-1">
                <MapPin className="h-3 w-3 shrink-0 text-primary" />
                {venue.city}
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-lg bg-black/65 px-2 py-1 text-xs font-bold backdrop-blur-sm">
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
              <span>{venue.ratingAvg > 0 ? venue.ratingAvg.toFixed(1) : "New"}</span>
            </div>
          </div>
        </div>

        <div className="p-4 space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {venue.sports.slice(0, 3).map((s) => (
              <span
                key={s.slug}
                className="inline-flex items-center gap-1 rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium"
              >
                <span>{s.emoji}</span>
                <span>{s.name}</span>
              </span>
            ))}
            {venue.sports.length > 3 && (
              <span className="text-[11px] text-muted-foreground self-center">
                +{venue.sports.length - 3} more
              </span>
            )}
          </div>

          <div className="flex items-center justify-between pt-1 border-t border-border/60">
            <div className="text-xs text-muted-foreground">
              {venue.isFreeBooking || venue.minPrice === 0 ? (
                <span className="font-display text-sm font-bold text-primary">
                  Free Booking (₹0)
                </span>
              ) : (
                <>
                  Starts from{" "}
                  <span className="font-display text-sm font-bold text-foreground">
                    {formatInr(venue.minPrice ?? 500)}
                  </span>
                  /slot
                </>
              )}
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
              <Sparkles className="h-3 w-3" />{" "}
              {venue.isFreeBooking ? "Book Free Slot" : "Book Slot"}
            </span>
          </div>
        </div>
      </Link>
    </motion.div>
  );
}
