import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth/session";
import { getCourtAvailability } from "@/lib/slots/engine";
import { haversineKm, safeJsonParse, time24ToMinutes } from "@/lib/utils";
import { getLocalDateString } from "@/lib/timezone";

export async function GET(request: Request) {
  const user = await getSessionUser();
  const url = new URL(request.url);

  const q = (url.searchParams.get("q") || url.searchParams.get("place") || "")
    .trim()
    .toLowerCase();
  const city = url.searchParams.get("city")?.trim() || "";
  const sportSlug = url.searchParams.get("sport")?.trim() || "";
  const indoorParam = url.searchParams.get("indoor");
  const minRating = Number(url.searchParams.get("minRating") || "0");
  const maxPrice = Number(url.searchParams.get("maxPrice") || "0");
  const minPriceFilter = Number(url.searchParams.get("minPrice") || "0");
  const dateParam = url.searchParams.get("date")?.trim() || "";
  const timeParam = url.searchParams.get("time")?.trim() || ""; // "morning"|"afternoon"|"evening"|"HH:MM"
  const amenitiesParam = url.searchParams.get("amenities")?.trim() || "";
  const requiredAmenities = amenitiesParam
    ? amenitiesParam.split(",").map((a) => a.trim()).filter(Boolean)
    : [];
  const latParam = url.searchParams.get("lat");
  const lngParam = url.searchParams.get("lng");
  const radiusKm = Number(url.searchParams.get("radiusKm") || "0");
  const freeOnly = url.searchParams.get("freeOnly") === "true";
  const userLat = latParam ? Number(latParam) : null;
  const userLng = lngParam ? Number(lngParam) : null;

  const [venuesRaw, favRows] = await Promise.all([
    prisma.venue.findMany({
      where: {
        status: "APPROVED",
        isFreeBooking: freeOnly,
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
      orderBy: [{ ratingAvg: "desc" }, { reviewCount: "desc" }, { createdAt: "desc" }],
    }),
    user
      ? prisma.favorite.findMany({
          where: { userId: user.id },
          select: { venueId: true },
        })
      : Promise.resolve([]),
  ]);

  const favSet = new Set(favRows.map((f) => f.venueId));
  const availableCities = Array.from(
    new Set(venuesRaw.map((v) => v.city).filter(Boolean))
  ).sort();

  const targetDate =
    dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)
      ? dateParam
      : getLocalDateString(new Date(), "Asia/Kolkata");

  const filteredBase = venuesRaw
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
        state: v.state,
        pincode: v.pincode,
        address: v.address,
        latitude: v.latitude,
        longitude: v.longitude,
        photos: v.photos,
        amenities: v.amenities,
        amenitiesList: ams,
        isIndoor: v.isIndoor,
        isFreeBooking: v.isFreeBooking,
        ratingAvg: v.ratingAvg,
        reviewCount: v.reviewCount,
        minPrice: v.isFreeBooking ? 0 : minP,
        sports,
        courts: v.courts,
        distanceKm,
        isFavorited: favSet.has(v.id),
      };
    })
    .filter((v) => {
      if (q) {
        const hay = `${v.name} ${v.city} ${v.state} ${v.pincode} ${v.address} ${v.sports.map((s) => s.name).join(" ")}`.toLowerCase();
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

  // Check real-time slot availability when date or time filter is provided
  const checkTimeAvailability = Boolean(dateParam || timeParam);
  const venuesWithAvailability = await Promise.all(
    filteredBase.map(async (v) => {
      let matchingOpenSlots = 0;
      const relevantCourts = sportSlug
        ? v.courts.filter((c) => c.sport.slug === sportSlug)
        : v.courts;

      if (relevantCourts.length > 0) {
        const availList = await Promise.all(
          relevantCourts.map((c) =>
            getCourtAvailability({
              courtId: c.id,
              slotDate: targetDate,
              currentUserId: user?.id ?? null,
            })
          )
        );
        for (const av of availList) {
          if (!av) continue;
          for (const slot of av.slots) {
            if (slot.status !== "AVAILABLE" && !slot.lockedBySelf) continue;
            if (!timeParam) {
              matchingOpenSlots += 1;
            } else if (timeParam === "morning") {
              if (slot.startMinute >= 360 && slot.startMinute < 720) matchingOpenSlots += 1;
            } else if (timeParam === "afternoon") {
              if (slot.startMinute >= 720 && slot.startMinute < 1020) matchingOpenSlots += 1;
            } else if (timeParam === "evening") {
              if (slot.startMinute >= 1020 && slot.startMinute <= 1380) matchingOpenSlots += 1;
            } else if (/^\d{2}:\d{2}$/.test(timeParam)) {
              const targetMin = time24ToMinutes(timeParam);
              if (targetMin >= slot.startMinute && targetMin < slot.endMinute) {
                matchingOpenSlots += 1;
              }
            }
          }
        }
      }

      const { courts: _courts, ...rest } = v;
      return {
        ...rest,
        availableSlotsCount: matchingOpenSlots,
      };
    })
  );

  const finalVenues = checkTimeAvailability
    ? venuesWithAvailability.filter((v) => v.availableSlotsCount > 0)
    : venuesWithAvailability;

  if (userLat !== null && userLng !== null) {
    finalVenues.sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
  }

  return NextResponse.json({ venues: finalVenues, availableCities });
}
