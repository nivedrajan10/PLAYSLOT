import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { verifyCsrfOrigin } from "@/lib/auth/csrf";

const couponSchema = z.object({
  venueId: z.string().min(1),
  code: z
    .string()
    .min(3)
    .max(20)
    .transform((v) => v.toUpperCase().trim()),
  title: z.string().min(3).max(100),
  discountType: z.enum(["PERCENT", "FLAT"]),
  discountValue: z.coerce.number().positive(),
  minOrderInr: z.coerce.number().min(0).default(0),
  maxDiscountInr: z.coerce.number().positive().optional().nullable(),
  usageLimit: z.coerce.number().int().min(1).default(100),
  validDays: z.coerce.number().int().min(1).max(365).default(30),
});

export async function GET() {
  const { user, error } = await requireRole(["VENUE_ADMIN"]);
  if (error) return error;

  const coupons = await prisma.coupon.findMany({
    where: { venue: { ownerId: user.id } },
    include: { venue: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ coupons });
}

export async function POST(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const { user, error } = await requireRole(["VENUE_ADMIN"]);
  if (error) return error;

  const body = await request.json();
  const parsed = couponSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid coupon" },
      { status: 400 }
    );
  }

  const venue = await prisma.venue.findFirst({
    where: { id: parsed.data.venueId, ownerId: user.id },
  });
  if (!venue) {
    return NextResponse.json({ error: "Venue not found" }, { status: 404 });
  }

  const now = new Date();
  const validTo = new Date(now.getTime() + parsed.data.validDays * 86_400_000);

  try {
    const coupon = await prisma.coupon.create({
      data: {
        venueId: parsed.data.venueId,
        code: parsed.data.code,
        title: parsed.data.title,
        discountType: parsed.data.discountType,
        discountValue: parsed.data.discountValue,
        minOrderInr: parsed.data.minOrderInr,
        maxDiscountInr: parsed.data.maxDiscountInr ?? null,
        usageLimit: parsed.data.usageLimit,
        validFrom: now,
        validTo,
      },
    });
    return NextResponse.json({ coupon }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Coupon code already exists" }, { status: 409 });
  }
}

export async function PATCH(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const { user, error } = await requireRole(["VENUE_ADMIN"]);
  if (error) return error;

  const body = await request.json();
  const id = typeof body?.id === "string" ? body.id : "";
  const existing = await prisma.coupon.findFirst({
    where: { id, venue: { ownerId: user.id } },
  });
  if (!existing) {
    return NextResponse.json({ error: "Coupon not found" }, { status: 404 });
  }

  const updated = await prisma.coupon.update({
    where: { id },
    data: { isActive: !existing.isActive },
  });

  return NextResponse.json({ coupon: updated });
}
