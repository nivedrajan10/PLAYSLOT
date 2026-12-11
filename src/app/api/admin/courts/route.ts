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
  basePriceInr: z.coerce.number().int().min(50).max(50000),
  capacity: z.coerce.number().int().min(1).max(100).default(10),
  isIndoor: z.boolean().default(false),
});

export async function GET() {
  const { user, error } = await requireRole(["VENUE_ADMIN"]);
  if (error) return error;

  const courts = await prisma.court.findMany({
    where: { venue: { ownerId: user.id } },
    include: {
      venue: { select: { id: true, name: true, city: true } },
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

  const { user, error } = await requireRole(["VENUE_ADMIN"]);
  if (error) return error;

  const body = await request.json();
  const parsed = courtSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid court input" },
      { status: 400 }
    );
  }

  const venue = await prisma.venue.findFirst({
    where: { id: parsed.data.venueId, ownerId: user.id },
  });
  if (!venue) {
    return NextResponse.json({ error: "Venue not found" }, { status: 404 });
  }

  const court = await prisma.court.create({
    data: parsed.data,
    include: { sport: true, venue: true },
  });

  return NextResponse.json({ court }, { status: 201 });
}

export async function PATCH(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const { user, error } = await requireRole(["VENUE_ADMIN"]);
  if (error) return error;

  const body = await request.json();
  const id = typeof body?.id === "string" ? body.id : "";
  const court = await prisma.court.findFirst({
    where: { id, venue: { ownerId: user.id } },
  });
  if (!court) {
    return NextResponse.json({ error: "Court not found" }, { status: 404 });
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
