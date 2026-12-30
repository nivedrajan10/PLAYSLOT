import { NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/auth/rate-limit";
import { isValidLatLng, roundCoord } from "@/lib/geo";

interface NominatimItem {
  display_name?: string;
  lat?: string;
  lon?: string;
  address?: {
    suburb?: string;
    neighbourhood?: string;
    city?: string;
    town?: string;
    village?: string;
    state?: string;
    postcode?: string;
  };
}

export async function GET(request: Request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`geocode:${ip}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many map searches. Retry in ${rl.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  const url = new URL(request.url);
  const q = url.searchParams.get("q")?.trim() ?? "";
  const latParam = url.searchParams.get("lat");
  const lngParam = url.searchParams.get("lng");

  try {
    if (latParam !== null && lngParam !== null) {
      const lat = Number(latParam);
      const lng = Number(lngParam);
      if (!isValidLatLng(lat, lng)) {
        return NextResponse.json({ error: "Invalid coordinates" }, { status: 400 });
      }

      const revUrl = new URL("https://nominatim.openstreetmap.org/reverse");
      revUrl.searchParams.set("format", "jsonv2");
      revUrl.searchParams.set("lat", String(lat));
      revUrl.searchParams.set("lon", String(lng));
      revUrl.searchParams.set("addressdetails", "1");

      const res = await fetch(revUrl.toString(), {
        headers: {
          "User-Agent": "PlaySlot/1.0 (https://playslot-henna.vercel.app)",
          "Accept-Language": "en",
        },
        cache: "no-store",
      });

      if (!res.ok) {
        return NextResponse.json({ result: null });
      }
      const data = (await res.json()) as NominatimItem;
      const city =
        data.address?.city ||
        data.address?.town ||
        data.address?.village ||
        data.address?.suburb ||
        "";

      return NextResponse.json({
        result: data.display_name
          ? {
              displayName: data.display_name,
              city,
              lat: roundCoord(lat),
              lng: roundCoord(lng),
            }
          : null,
      });
    }

    if (q.length < 2) {
      return NextResponse.json(
        { error: "Enter at least 2 characters to search a location" },
        { status: 400 }
      );
    }

    const searchUrl = new URL("https://nominatim.openstreetmap.org/search");
    searchUrl.searchParams.set("format", "jsonv2");
    searchUrl.searchParams.set("addressdetails", "1");
    searchUrl.searchParams.set("limit", "5");
    searchUrl.searchParams.set("q", q);

    const res = await fetch(searchUrl.toString(), {
      headers: {
        "User-Agent": "PlaySlot/1.0 (https://playslot-henna.vercel.app)",
        "Accept-Language": "en",
      },
      cache: "no-store",
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: "Location search temporarily unavailable" },
        { status: 502 }
      );
    }

    const rows = (await res.json()) as NominatimItem[];
    const results = rows
      .map((r) => {
        const lat = Number(r.lat);
        const lng = Number(r.lon);
        if (!isValidLatLng(lat, lng) || !r.display_name) return null;
        const city =
          r.address?.city ||
          r.address?.town ||
          r.address?.village ||
          r.address?.suburb ||
          "";
        return {
          displayName: r.display_name,
          city,
          lat: roundCoord(lat),
          lng: roundCoord(lng),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    return NextResponse.json({ results });
  } catch (err) {
    console.error("Geocode error:", err);
    return NextResponse.json(
      { error: "Could not look up location" },
      { status: 500 }
    );
  }
}
