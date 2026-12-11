import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth/session";
import { haversineKm, safeJsonParse } from "@/lib/utils";

export async function GET(request: Request) {
  const user = await getSessionUser();
  const url = new URL(request.url);

  const q = url.searchParams.get("q")?.trim().toLowerCase() || "";
  const city = url.searchParams.get("city")?.trim() || "";
  const sportSlug = url.searchParams.get("sport")?.trim() || "";
  const indoorParam = url.searchParams.get("indoor");
  const minRating = Number(url.searchParams.get("minRating") || "0");
  const maxPrice = Number(url.searchParams.get("maxPrice") || "0");
  const minPriceFilter = Number(url.searchParams.get("minPrice") || "0");
  const amenitiesParam = url.searchParams.get("amenities")?.trim() || "";
  const requiredAmenities = amenitiesParam
    ? amenitiesParam.split(",").map((a) => a.trim()).filter(Boolean)
    : [];
  const latParam = url.searchParams.get("lat");
  const lngParam = url.searchParams.get("lng");
  const radiusKm = Number(url.searchParams.get("radiusKm") || "0");
  const userLat = latParam ? Number(latParam) : null;
  const userLng = lngParam ? Number(lngParam) : null;

  const [venuesRaw, favRows] = await Promise.all([
    prisma.venue.findMany({
      where: {
        status: "APPROVED",
        ...(city ? { city } : {}),
        ...(indoorParam === "true" ? { isIndoor: true } : {}),
        ...(indoorParam === "false" ? { isIndoor: false } : {}),
        ...(minRating > 0 ? { ratingAvg: { gte: minRating } } : {}),
      },
      include: {
        courts: {
          where: { isActive: true },
          include: { sport: true },
        },
      },
      orderBy: [{ ratingAvg: "desc" }, { reviewCount: "desc" }],
    }),
    user
      ? prisma.favorite.findMany({
          where: { userId: user.id },
          select: { venueId: true },
        })
      : Promise.resolve([]),
  ]);

  const favSet = new Set(favRows.map((f) => f.venueId));

  const results = venuesRaw
    .map((v) => {
      const ams = safeJsonParse<string[]>(v.amenities, []);
      const sportMap = new Map<string, { name: string; emoji: string; slug: string }>();
      let lowestPrice = Infinity;
      for (const c of v.courts) {
        if (c.basePriceInr < lowestPrice) lowestPrice = c.basePriceInr;
        sportMap.set(c.sport.slug, {
          name: c.sport.name,
          emoji: c.sport.emoji,
          slug: c.sport.slug,
        });
      }
      const sports = Array.from(sportMap.values());
      const minP = lowestPrice === Infinity ? 500 : lowestPrice;
      const distanceKm =
        userLat !== null && userLng !== null && !Number.isNaN(userLat) && !Number.isNaN(userLng)
          ? haversineKm(userLat, userLng, v.latitude, v.longitude)
          : null;

      return {
        id: v.id,
        name: v.name,
        slug: v.slug,
        city: v.city,
        address: v.address,
        latitude: v.latitude,
        longitude: v.longitude,
        photos: v.photos,
        amenities: v.amenities,
        amenitiesList: ams,
        isIndoor: v.isIndoor,
        ratingAvg: v.ratingAvg,
        reviewCount: v.reviewCount,
        minPrice: minP,
        sports,
        distanceKm,
        isFavorited: favSet.has(v.id),
      };
    })
    .filter((v) => {
      if (q) {
        const hay = `${v.name} ${v.address} ${v.city} ${v.sports.map((s) => s.name).join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (sportSlug && !v.sports.some((s) => s.slug === sportSlug)) return false;
      if (minPriceFilter > 0 && v.minPrice < minPriceFilter) return false;
      if (maxPrice > 0 && v.minPrice > maxPrice) return false;
      if (
        requiredAmenities.length > 0 &&
        !requiredAmenities.every((am) => v.amenitiesList.includes(am))
      ) {
        return false;
      }
      if (radiusKm > 0 && v.distanceKm !== null && v.distanceKm > radiusKm) {
        return false;
      }
      return true;
    });

  if (userLat !== null && userLng !== null) {
    results.sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
  }

  return NextResponse.json({ venues: results });
}
