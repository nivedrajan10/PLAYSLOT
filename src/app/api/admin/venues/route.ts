import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { verifyCsrfOrigin } from "@/lib/auth/csrf";
import { writeAuditLog } from "@/lib/audit";
import { slugify } from "@/lib/utils";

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
  openingHours: z.record(z.any()).optional(),
  holidays: z.array(z.string()).default([]),
  isIndoor: z.boolean().default(false),
  gstin: z.string().max(20).optional(),
});

const DEFAULT_HOURS = {
  "0": { open: "06:00", close: "23:00" },
  "1": { open: "06:00", close: "23:00" },
  "2": { open: "06:00", close: "23:00" },
  "3": { open: "06:00", close: "23:00" },
  "4": { open: "06:00", close: "23:00" },
  "5": { open: "06:00", close: "23:00" },
  "6": { open: "06:00", close: "23:00" },
};

export async function GET() {
  const { user, error } = await requireRole(["VENUE_ADMIN"]);
  if (error) return error;

  const venues = await prisma.venue.findMany({
    where: { ownerId: user.id },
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
  const baseSlug = slugify(d.name);
  const slug = `${baseSlug}-${Math.floor(100 + Math.random() * 899)}`;

  const venue = await prisma.venue.create({
    data: {
      ownerId: user.id,
      name: d.name,
      slug,
      description: d.description,
      address: d.address,
      city: d.city,
      state: d.state,
      pincode: d.pincode,
      latitude: d.latitude,
      longitude: d.longitude,
      phone: d.phone,
      email: d.email || null,
      photos: JSON.stringify(d.photos),
      amenities: JSON.stringify(d.amenities),
      rules: d.rules ?? null,
      cancellationPolicy: d.cancellationPolicy,
      openingHours: JSON.stringify(d.openingHours ?? DEFAULT_HOURS),
      holidays: JSON.stringify(d.holidays),
      isIndoor: d.isIndoor,
      gstin: d.gstin ?? null,
      status: "PENDING",
    },
  });

  const superAdmins = await prisma.user.findMany({
    where: { roleName: "SUPER_ADMIN", status: "ACTIVE" },
    select: { id: true },
  });
  if (superAdmins.length > 0) {
    await prisma.notification.createMany({
      data: superAdmins.map((sa) => ({
        userId: sa.id,
        type: "APPROVAL",
        title: "New Venue Submission",
        message: `${venue.name} (${venue.city}) submitted for approval.`,
        link: "/super-admin/approvals",
      })),
    });
  }

  await writeAuditLog({
    actorId: user.id,
    actorRole: user.role,
    action: "VENUE_CREATED",
    entityType: "Venue",
    entityId: venue.id,
    metadata: { name: venue.name, city: venue.city },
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

  const existing = await prisma.venue.findFirst({
    where: { id, ownerId: user.id },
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
      ...(d.city !== undefined ? { city: d.city } : {}),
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
