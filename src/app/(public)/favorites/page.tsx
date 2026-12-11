"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Heart } from "lucide-react";
import { PublicShell, type ShellUser } from "@/components/layout/public-shell";
import { VenueCard, type VenueCardData } from "@/components/home/venue-card";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function FavoritesPage() {
  const [user, setUser] = useState<ShellUser | null>(null);
  const [venues, setVenues] = useState<VenueCardData[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([fetch("/api/auth/me"), fetch("/api/favorites")]).then(
      async ([mRes, fRes]) => {
        if (mRes.ok) {
          const m = await mRes.json();
          setUser(m.user ?? null);
        }
        if (fRes.ok) {
          const f = await fRes.json();
          const mapped: VenueCardData[] = (f.favorites ?? []).map(
            (row: {
              venue: {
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
                courts: { basePriceInr: number; sport: { name: string; emoji: string; slug: string } }[];
              };
            }) => ({
              ...row.venue,
              minPrice: Math.min(...row.venue.courts.map((c) => c.basePriceInr), 500),
              sports: row.venue.courts.map((c) => c.sport),
              isFavorited: true,
            })
          );
          setVenues(mapped);
        }
        setLoading(false);
      }
    );
  }, []);

  return (
    <PublicShell user={user}>
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 space-y-6">
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold">
          Saved Venues
        </h1>

        {loading ? (
          <p className="text-sm text-muted-foreground">Loading favorites...</p>
        ) : venues.length === 0 ? (
          <Card className="p-10 text-center space-y-3">
            <Heart className="h-10 w-10 text-muted-foreground mx-auto" />
            <p className="font-display text-lg font-bold">No saved venues yet</p>
            <Button asChild>
              <Link href="/explore">Browse Venues</Link>
            </Button>
          </Card>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {venues.map((v) => (
              <VenueCard key={v.id} venue={v} canFavorite />
            ))}
          </div>
        )}
      </div>
    </PublicShell>
  );
}
