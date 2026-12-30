import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { verifyCsrfOrigin } from "@/lib/auth/csrf";

const courtSchema = z.object({
  venueId: z.string().min(1),
  sportId: z.string().min(1),
  name: z.string().min(2).max(100),
  surfaceType: z.string().max(60).optional(),
  slotDurationMin: z.coerce.number().int().refine((n) => [30, 60, 90].includes(n)),
  basePriceInr: z.coerce.number().int().min(0).max(50000),
  capacity: z.coerce.number().int().min(1).max(100).default(10),
  isIndoor: z.boolean().default(false),
});

export async function GET() {
  const { error } = await requireRole(["VENUE_ADMIN"]);
  if (error) return error;

  const courts = await prisma.court.findMany({
    include: {
      venue: { select: { id: true, name: true, city: true, isFreeBooking: true } },
      sport: { select: { id: true, name: true, emoji: true } },
      pricingRules: true,
      blockedSlots: { orderBy: { slotDate: "asc" } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ courts });
}

export async function POST(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const { error } = await requireRole(["VENUE_ADMIN"]);
  if (error) return error;

  const body = await request.json();
  const parsed = courtSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid court input" },
      { status: 400 }
    );
  }

  const venue = await prisma.venue.findUnique({
    where: { id: parsed.data.venueId },
  });
  if (!venue) {
    return NextResponse.json({ error: "Venue not found" }, { status: 404 });
  }

  if (!venue.isFreeBooking && parsed.data.basePriceInr < 50) {
    return NextResponse.json(
      { error: "Paid venue courts must have a slot price of at least ₹50." },
      { status: 400 }
    );
  }

  const court = await prisma.court.create({
    data: {
      ...parsed.data,
      basePriceInr: venue.isFreeBooking ? 0 : parsed.data.basePriceInr,
    },
    include: { sport: true, venue: true },
  });

  return NextResponse.json({ court }, { status: 201 });
}

export async function PATCH(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const { error } = await requireRole(["VENUE_ADMIN"]);
  if (error) return error;

  const body = await request.json();
  const id = typeof body?.id === "string" ? body.id : "";
  const court = await prisma.court.findUnique({
    where: { id },
    include: { venue: { select: { isFreeBooking: true } } },
  });
  if (!court) {
    return NextResponse.json({ error: "Court not found" }, { status: 404 });
  }

  if (typeof body.basePriceInr === "number") {
    if (court.venue.isFreeBooking && body.basePriceInr !== 0) {
      return NextResponse.json(
        { error: "Free ground courts must keep slot price at ₹0." },
        { status: 400 }
      );
    }
    if (!court.venue.isFreeBooking && body.basePriceInr < 50) {
      return NextResponse.json(
        { error: "Paid venue courts require slot price >= ₹50." },
        { status: 400 }
      );
    }
  }

  const updated = await prisma.court.update({
    where: { id },
    data: {
      ...(typeof body.basePriceInr === "number" ? { basePriceInr: body.basePriceInr } : {}),
      ...(typeof body.isActive === "boolean" ? { isActive: body.isActive } : {}),
      ...(typeof body.name === "string" ? { name: body.name } : {}),
    },
  });

  return NextResponse.json({ court: updated });
}
