import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { verifyCsrfOrigin } from "@/lib/auth/csrf";
import { getPaymentProvider } from "@/lib/payments/provider";

const createOrderSchema = z.object({
  lockGroupId: z.string().min(1),
  couponCode: z.string().optional().nullable(),
});

export async function POST(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const { user, error } = await requireRole(["USER"]);
  if (error) return error;

  const body = await request.json();
  const parsed = createOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid order request" }, { status: 400 });
  }

  const now = new Date();
  const locks = await prisma.slotLock.findMany({
    where: {
      lockGroupId: parsed.data.lockGroupId,
      userId: user.id,
      expiresAt: { gt: now },
    },
    include: { court: { include: { venue: true } } },
  });

  if (locks.length === 0) {
    return NextResponse.json(
      { error: "Slot lock expired. Please re-select slots." },
      { status: 409 }
    );
  }

  const venueId = locks[0].court.venueId;
  if (locks[0].court.venue.isFreeBooking) {
    return NextResponse.json(
      { error: "Free ground bookings do not require payment." },
      { status: 400 }
    );
  }
  const subtotalInr = locks.reduce((s, l) => s + l.priceInr, 0);

  let discountInr = 0;
  if (parsed.data.couponCode) {
    const coupon = await prisma.coupon.findUnique({
      where: { code: parsed.data.couponCode.trim().toUpperCase() },
    });
    if (
      coupon &&
      coupon.isActive &&
      coupon.validFrom <= now &&
      coupon.validTo >= now &&
      coupon.usedCount < coupon.usageLimit &&
      (!coupon.venueId || coupon.venueId === venueId) &&
      subtotalInr >= coupon.minOrderInr
    ) {
      discountInr =
        coupon.discountType === "PERCENT"
          ? (subtotalInr * coupon.discountValue) / 100
          : coupon.discountValue;
      if (coupon.maxDiscountInr && discountInr > coupon.maxDiscountInr) {
        discountInr = coupon.maxDiscountInr;
      }
      discountInr = Math.min(subtotalInr, Math.round(discountInr * 100) / 100);
    }
  }

  const setting = await prisma.platformSetting.findUnique({ where: { id: "default" } });
  const gstPct = setting?.gstPercent ?? 18;
  const taxable = Math.max(0, subtotalInr - discountInr);
  const gstInr = Math.round(taxable * (gstPct / 100) * 100) / 100;
  const totalInr = Math.round((taxable + gstInr) * 100) / 100;

  const provider = getPaymentProvider();
  const order = await provider.createOrder({
    amountInr: totalInr,
    receipt: `rcpt_${parsed.data.lockGroupId.slice(0, 12)}`,
    notes: { lockGroupId: parsed.data.lockGroupId, userId: user.id },
  });

  return NextResponse.json({
    order,
    breakdown: { subtotalInr, discountInr, gstInr, totalInr },
  });
}
