import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { verifyCsrfOrigin } from "@/lib/auth/csrf";

const validateSchema = z.object({
  code: z.string().min(2).transform((v) => v.trim().toUpperCase()),
  venueId: z.string().min(1),
  subtotalInr: z.coerce.number().positive(),
});

export async function POST(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const { error } = await requireRole(["USER"]);
  if (error) return error;

  const body = await request.json();
  const parsed = validateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a valid coupon code" }, { status: 400 });
  }

  const now = new Date();
  const coupon = await prisma.coupon.findUnique({
    where: { code: parsed.data.code },
  });

  if (
    !coupon ||
    !coupon.isActive ||
    coupon.validFrom > now ||
    coupon.validTo < now ||
    coupon.usedCount >= coupon.usageLimit ||
    (coupon.venueId && coupon.venueId !== parsed.data.venueId)
  ) {
    return NextResponse.json(
      { error: "Coupon is invalid, expired, or not valid at this venue" },
      { status: 400 }
    );
  }

  if (parsed.data.subtotalInr < coupon.minOrderInr) {
    return NextResponse.json(
      { error: `Minimum order of ₹${coupon.minOrderInr} required for ${coupon.code}` },
      { status: 400 }
    );
  }

  let discountInr =
    coupon.discountType === "PERCENT"
      ? (parsed.data.subtotalInr * coupon.discountValue) / 100
      : coupon.discountValue;

  if (coupon.maxDiscountInr && discountInr > coupon.maxDiscountInr) {
    discountInr = coupon.maxDiscountInr;
  }

  discountInr = Math.min(parsed.data.subtotalInr, Math.round(discountInr * 100) / 100);

  return NextResponse.json({
    valid: true,
    code: coupon.code,
    title: coupon.title,
    discountInr,
  });
}
