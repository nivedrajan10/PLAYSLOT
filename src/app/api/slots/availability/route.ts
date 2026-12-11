import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { getCourtAvailability } from "@/lib/slots/engine";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const courtId = url.searchParams.get("courtId");
  const slotDate = url.searchParams.get("date");

  if (!courtId || !slotDate || !/^\d{4}-\d{2}-\d{2}$/.test(slotDate)) {
    return NextResponse.json(
      { error: "Valid courtId and date (YYYY-MM-DD) are required" },
      { status: 400 }
    );
  }

  const user = await getSessionUser();
  const availability = await getCourtAvailability({
    courtId,
    slotDate,
    currentUserId: user?.id ?? null,
  });

  if (!availability) {
    return NextResponse.json({ error: "Court unavailable" }, { status: 404 });
  }

  return NextResponse.json(availability);
}
