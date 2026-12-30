import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { verifyCsrfOrigin } from "@/lib/auth/csrf";
import { writeAuditLog } from "@/lib/audit";
import { slugify } from "@/lib/utils";

const initialCourtSchema = z.object({
  sportId: z.string().min(1),
  name: z.string().min(2).max(100),
  slotDurationMin: z.coerce.number().int().refine((n) => [30, 60, 90].includes(n)),
  basePriceInr: z.coerce.number().int().min(0).max(50000),
  capacity: z.coerce.number().int().min(1).max(100).default(10),
});

const venueSchema = z.object({
  name: z.string().min(3).max(120),
  description: z.string().min(10).max(1000),
  address: z.string().min(5).max(250),
  city: z.string().min(2).max(80),
  state: z.string().max(80).default(""),
  pincode: z.string().max(12).default(""),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  phone: z.string().min(8).max(20),
  email: z.string().email().optional().or(z.literal("")),
  photos: z.array(z.string()).default([]),
  amenities: z.array(z.string()).default([]),
  rules: z.string().max(1000).optional(),
  cancellationPolicy: z
    .enum(["FREE_BEFORE_4H", "PARTIAL_BEFORE_2H", "NON_REFUNDABLE"])
    .default("FREE_BEFORE_4H"),
  openTime: z.string().regex(/^\d{2}:\d{2}$/).default("06:00"),
  closeTime: z.string().regex(/^\d{2}:\d{2}$/).default("23:00"),
  openingHours: z.record(z.any()).optional(),
  holidays: z.array(z.string()).default([]),
  isIndoor: z.boolean().default(false),
  isFreeBooking: z.boolean().default(false),
  gstin: z.string().max(20).optional(),
  initialCourt: initialCourtSchema.optional(),
});

function buildOpeningHours(open: string, close: string) {
  return {
    "0": { open, close },
    "1": { open, close },
    "2": { open, close },
    "3": { open, close },
    "4": { open, close },
    "5": { open, close },
    "6": { open, close },
  };
}

export async function GET(request: Request) {
  const { error } = await requireRole(["VENUE_ADMIN"]);
  if (error) return error;

  const scope = new URL(request.url).searchParams.get("scope");
  const where =
    scope === "free"
      ? { isFreeBooking: true }
      : scope === "paid"
      ? { isFreeBooking: false }
      : {};

  const venues = await prisma.venue.findMany({
    where,
    include: {
      courts: { include: { sport: true } },
      _count: { select: { bookings: true, reviews: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ venues });
}

export async function POST(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const { user, error } = await requireRole(["VENUE_ADMIN"]);
  if (error) return error;

  const body = await request.json();
  const parsed = venueSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid venue data" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  if (!d.isFreeBooking && d.initialCourt && d.initialCourt.basePriceInr < 50) {
    return NextResponse.json(
      {
        error:
          "Paid sports centers require slot price >= ₹50. Use the Free Grounds section to add free grounds.",
      },
      { status: 400 }
    );
  }
  if (d.isFreeBooking && !d.initialCourt) {
    return NextResponse.json(
      { error: "Free booking ground requires an initial sport and ground/court setup." },
      { status: 400 }
    );
  }

  const baseSlug = slugify(d.name);
  const slug = `${baseSlug}-${Math.floor(100 + Math.random() * 899)}`;

  const venue = await prisma.venue.create({
    data: {
      ownerId: user.id,
      name: d.name,
      slug,
      description: d.description,
      address: d.address,
      city: d.city.trim(),
      state: d.state,
      pincode: d.pincode,
      latitude: d.latitude,
      longitude: d.longitude,
      phone: d.phone,
      email: d.email || null,
      photos: JSON.stringify(d.photos),
      amenities: JSON.stringify(d.amenities),
      rules: d.rules ?? null,
      cancellationPolicy: d.isFreeBooking ? "FREE_BEFORE_4H" : d.cancellationPolicy,
      openingHours: JSON.stringify(
        d.openingHours ?? buildOpeningHours(d.openTime, d.closeTime)
      ),
      holidays: JSON.stringify(d.holidays),
      isIndoor: d.isIndoor,
      isFreeBooking: d.isFreeBooking,
      gstin: d.isFreeBooking ? null : d.gstin ?? null,
      // Sole Admin creates live centers immediately
      status: "APPROVED",
      ...(d.initialCourt
        ? {
            courts: {
              create: {
                sportId: d.initialCourt.sportId,
                name: d.initialCourt.name,
                slotDurationMin: d.initialCourt.slotDurationMin,
                basePriceInr: d.isFreeBooking ? 0 : d.initialCourt.basePriceInr,
                capacity: d.initialCourt.capacity,
                isIndoor: d.isIndoor,
                isActive: true,
              },
            },
          }
        : {}),
    },
    include: {
      courts: { include: { sport: true } },
    },
  });

  await writeAuditLog({
    actorId: user.id,
    actorRole: user.role,
    action: "VENUE_CREATED",
    entityType: "Venue",
    entityId: venue.id,
    metadata: { name: venue.name, city: venue.city, status: venue.status },
  });

  return NextResponse.json({ venue }, { status: 201 });
}

export async function PATCH(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const { user, error } = await requireRole(["VENUE_ADMIN"]);
  if (error) return error;

  const body = await request.json();
  const id = typeof body?.id === "string" ? body.id : "";
  if (!id) {
    return NextResponse.json({ error: "Venue id is required" }, { status: 400 });
  }

  const existing = await prisma.venue.findUnique({
    where: { id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Venue not found" }, { status: 404 });
  }

  const parsed = venueSchema.partial().safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid update" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const venue = await prisma.venue.update({
    where: { id },
    data: {
      ...(d.name !== undefined ? { name: d.name } : {}),
      ...(d.description !== undefined ? { description: d.description } : {}),
      ...(d.address !== undefined ? { address: d.address } : {}),
      ...(d.city !== undefined ? { city: d.city.trim() } : {}),
      ...(d.latitude !== undefined ? { latitude: d.latitude } : {}),
      ...(d.longitude !== undefined ? { longitude: d.longitude } : {}),
      ...(d.phone !== undefined ? { phone: d.phone } : {}),
      ...(d.photos !== undefined ? { photos: JSON.stringify(d.photos) } : {}),
      ...(d.amenities !== undefined ? { amenities: JSON.stringify(d.amenities) } : {}),
      ...(d.rules !== undefined ? { rules: d.rules } : {}),
      ...(d.cancellationPolicy !== undefined
        ? { cancellationPolicy: d.cancellationPolicy }
        : {}),
      ...(d.openingHours !== undefined
        ? { openingHours: JSON.stringify(d.openingHours) }
        : {}),
      ...(d.holidays !== undefined ? { holidays: JSON.stringify(d.holidays) } : {}),
      ...(d.isIndoor !== undefined ? { isIndoor: d.isIndoor } : {}),
      ...(d.gstin !== undefined ? { gstin: d.gstin } : {}),
    },
  });

  return NextResponse.json({ venue });
}

export async function DELETE(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const { user, error } = await requireRole(["VENUE_ADMIN"]);
  if (error) return error;

  const url = new URL(request.url);
  const id = url.searchParams.get("id") ?? "";
  if (!id) {
    return NextResponse.json({ error: "Venue id required" }, { status: 400 });
  }

  const existing = await prisma.venue.findUnique({
    where: { id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Venue not found" }, { status: 404 });
  }

  await prisma.venue.delete({ where: { id } });

  await writeAuditLog({
    actorId: user.id,
    actorRole: user.role,
    action: "VENUE_DELETED",
    entityType: "Venue",
    entityId: id,
    metadata: { name: existing.name },
  });

  return NextResponse.json({ deleted: true });
}
