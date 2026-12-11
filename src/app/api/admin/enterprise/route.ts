import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { verifyCsrfOrigin } from "@/lib/auth/csrf";
import { getDayOfWeekForDate, localSlotToUtc } from "@/lib/timezone";
import { calculateSlotPrice } from "@/lib/slots/engine";

const corpSchema = z.object({
  kind: z.literal("CORPORATE"),
  venueId: z.string().min(1),
  companyName: z.string().min(2).max(120),
  gstin: z.string().min(10).max(20),
  contactName: z.string().min(2).max(80),
  contactEmail: z.string().email(),
  contactPhone: z.string().min(8).max(20),
  creditLimit: z.coerce.number().min(1000).default(100000),
  discountPct: z.coerce.number().min(0).max(50).default(10),
});

const recurringSchema = z.object({
  kind: z.literal("RECURRING"),
  venueId: z.string().min(1),
  courtId: z.string().min(1),
  corporateAccountId: z.string().optional().nullable(),
  title: z.string().min(3).max(120),
  dayOfWeek: z.coerce.number().int().min(0).max(6),
  startMinute: z.coerce.number().int().min(360).max(1320),
  endMinute: z.coerce.number().int().min(390).max(1380),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export async function GET() {
  const { user, error } = await requireRole(["VENUE_ADMIN"]);
  if (error) return error;

  const [corporates, recurrings, invoices] = await Promise.all([
    prisma.corporateAccount.findMany({
      where: { venue: { ownerId: user.id } },
      include: { venue: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.recurringBooking.findMany({
      where: { venue: { ownerId: user.id } },
      include: {
        venue: { select: { name: true, gstin: true } },
        court: { include: { sport: true } },
        corporateAccount: true,
        _count: { select: { bookings: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.booking.findMany({
      where: {
        venue: { ownerId: user.id },
        invoiceNumber: { not: null },
      },
      include: {
        user: { select: { name: true, email: true } },
        venue: { select: { name: true, address: true, gstin: true } },
        corporateAccount: { select: { companyName: true, gstin: true } },
        slots: { include: { court: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
  ]);

  return NextResponse.json({ corporates, recurrings, invoices });
}

export async function POST(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const { user, error } = await requireRole(["VENUE_ADMIN"]);
  if (error) return error;

  const body = await request.json();

  if (body?.kind === "CORPORATE") {
    const parsed = corpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid corporate payload" },
        { status: 400 }
      );
    }
    const venue = await prisma.venue.findFirst({
      where: { id: parsed.data.venueId, ownerId: user.id },
    });
    if (!venue) return NextResponse.json({ error: "Venue not found" }, { status: 404 });

    const { kind: _k, ...rest } = parsed.data;
    const corp = await prisma.corporateAccount.create({ data: rest });
    return NextResponse.json({ corporate: corp }, { status: 201 });
  }

  const parsed = recurringSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid recurring booking input" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const court = await prisma.court.findFirst({
    where: { id: d.courtId, venueId: d.venueId, venue: { ownerId: user.id } },
    include: { venue: true, pricingRules: { where: { isActive: true } } },
  });
  if (!court) {
    return NextResponse.json({ error: "Court or venue not found" }, { status: 404 });
  }

  const tz = court.venue.timezone || "Asia/Kolkata";
  const dates: string[] = [];
  const start = new Date(`${d.startDate}T00:00:00Z`);
  const end = new Date(`${d.endDate}T00:00:00Z`);
  for (let cur = new Date(start); cur <= end && dates.length < 30; cur.setUTCDate(cur.getUTCDate() + 1)) {
    const iso = cur.toISOString().slice(0, 10);
    if (getDayOfWeekForDate(iso, tz) === d.dayOfWeek) {
      dates.push(iso);
    }
  }

  if (dates.length === 0) {
    return NextResponse.json(
      { error: "No matching weekday occurrences found in the date range" },
      { status: 400 }
    );
  }

  let discountPct = 0;
  if (d.corporateAccountId) {
    const corp = await prisma.corporateAccount.findUnique({
      where: { id: d.corporateAccountId },
    });
    discountPct = corp?.discountPct ?? 0;
  }

  const setting = await prisma.platformSetting.findUnique({ where: { id: "default" } });
  const gstPct = setting?.gstPercent ?? 18;
  const commPct = setting?.commissionPercent ?? 10;

  try {
    const result = await prisma.$transaction(async (tx) => {
      const recurring = await tx.recurringBooking.create({
        data: {
          venueId: d.venueId,
          courtId: d.courtId,
          createdById: user.id,
          corporateAccountId: d.corporateAccountId ?? null,
          title: d.title,
          dayOfWeek: d.dayOfWeek,
          startMinute: d.startMinute,
          endMinute: d.endMinute,
          startDate: d.startDate,
          endDate: d.endDate,
          status: "ACTIVE",
        },
      });

      let createdBookings = 0;
      for (const slotDate of dates) {
        const slotMins: number[] = [];
        for (
          let m = d.startMinute;
          m + court.slotDurationMin <= d.endMinute;
          m += court.slotDurationMin
        ) {
          slotMins.push(m);
        }
        if (slotMins.length === 0) continue;

        const keys = slotMins.map((m) => `${court.id}:${slotDate}:${m}`);
        const conflict = await tx.bookingSlot.findFirst({
          where: { activeSlotKey: { in: keys } },
        });
        if (conflict) {
          throw new Error(`Conflict detected on ${slotDate}`);
        }

        const slotPrices = slotMins.map((m) => ({
          m,
          ...calculateSlotPrice(
            court.basePriceInr,
            court.pricingRules,
            slotDate,
            m,
            tz
          ),
        }));

        const subtotal = slotPrices.reduce((s, x) => s + x.priceInr, 0);
        const discountInr = Math.round(subtotal * (discountPct / 100) * 100) / 100;
        const taxable = subtotal - discountInr;
        const gstInr = Math.round(taxable * (gstPct / 100) * 100) / 100;
        const platformFeeInr = Math.round(taxable * (commPct / 100) * 100) / 100;
        const totalInr = Math.round((taxable + gstInr) * 100) / 100;

        const code = `PS-CORP-${Math.floor(10000 + Math.random() * 89999)}`;
        await tx.booking.create({
          data: {
            bookingCode: code,
            userId: user.id,
            venueId: d.venueId,
            status: "CONFIRMED",
            subtotalInr: subtotal,
            discountInr,
            gstInr,
            platformFeeInr,
            totalInr,
            qrToken: `qr_${crypto.randomBytes(10).toString("hex")}`,
            invoiceNumber: `INV-${code}`,
            corporateAccountId: d.corporateAccountId ?? null,
            recurringBookingId: recurring.id,
            notes: `Recurring: ${d.title}`,
            slots: {
              create: slotPrices.map((sp) => ({
                courtId: court.id,
                slotDate,
                startMinute: sp.m,
                endMinute: sp.m + court.slotDurationMin,
                startTimeUtc: localSlotToUtc(slotDate, sp.m, tz),
                endTimeUtc: localSlotToUtc(slotDate, sp.m + court.slotDurationMin, tz),
                priceInr: sp.priceInr,
                activeSlotKey: `${court.id}:${slotDate}:${sp.m}`,
              })),
            },
            payments: {
              create: {
                provider: "CORPORATE_INVOICE",
                providerOrderId: `corp_${crypto.randomBytes(6).toString("hex")}`,
                amountInr: totalInr,
                status: "CAPTURED",
              },
            },
          },
        });
        createdBookings += 1;
      }

      return { recurring, createdBookings };
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Recurring booking conflict" },
      { status: 409 }
    );
  }
}
