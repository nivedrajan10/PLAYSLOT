import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import {
  getDayOfWeekForDate,
  getNowInTimezone,
  localSlotToUtc,
} from "@/lib/timezone";
import { minutesToTime12, safeJsonParse, time24ToMinutes } from "@/lib/utils";

export type SlotStatus =
  | "AVAILABLE"
  | "BOOKED"
  | "LOCKED"
  | "BLOCKED"
  | "PAST";

export interface ComputedSlot {
  startMinute: number;
  endMinute: number;
  label: string;
  endLabel: string;
  priceInr: number;
  ruleType: string;
  ruleName: string | null;
  isPeak: boolean;
  status: SlotStatus;
  lockedBySelf: boolean;
  lockExpiresAt: string | null;
  blockReason: string | null;
}

export const ATOMIC_SLOT_STEP_MIN = 30;

interface PricingRuleLike {
  name: string;
  ruleType: string;
  daysOfWeek: string;
  startMinute: number;
  endMinute: number;
  priceInr: number | null;
  multiplier: number | null;
  priority: number;
  isActive: boolean;
}

export function calculateSlotPrice(
  basePriceInr: number,
  pricingRules: PricingRuleLike[],
  slotDate: string,
  startMinute: number,
  timezone: string
): { priceInr: number; ruleType: string; ruleName: string | null } {
  if (basePriceInr <= 0) {
    return { priceInr: 0, ruleType: "FREE", ruleName: "Free Ground" };
  }
  const dayOfWeek = getDayOfWeekForDate(slotDate, timezone);

  const matching = pricingRules
    .filter((r) => {
      if (!r.isActive) return false;
      const days = safeJsonParse<number[]>(r.daysOfWeek, [0, 1, 2, 3, 4, 5, 6]);
      return (
        days.includes(dayOfWeek) &&
        startMinute >= r.startMinute &&
        startMinute < r.endMinute
      );
    })
    .sort((a, b) => b.priority - a.priority);

  const top = matching[0];
  if (!top) {
    return { priceInr: basePriceInr, ruleType: "STANDARD", ruleName: null };
  }

  let priceInr = basePriceInr;
  if (top.priceInr !== null && top.priceInr !== undefined) {
    priceInr = top.priceInr;
  } else if (top.multiplier !== null && top.multiplier !== undefined) {
    priceInr = Math.round(basePriceInr * top.multiplier);
  }

  return { priceInr, ruleType: top.ruleType, ruleName: top.name };
}

export function calculateAtomicBlockPrice(
  basePriceInr: number,
  courtSlotDurationMin: number,
  pricingRules: PricingRuleLike[],
  slotDate: string,
  startMinute: number,
  timezone: string,
  blockMinutes = ATOMIC_SLOT_STEP_MIN
): { priceInr: number; ruleType: string; ruleName: string | null } {
  if (basePriceInr <= 0) {
    return { priceInr: 0, ruleType: "FREE", ruleName: "Free Ground" };
  }
  const full = calculateSlotPrice(
    basePriceInr,
    pricingRules,
    slotDate,
    startMinute,
    timezone
  );
  const ratio = blockMinutes / Math.max(30, courtSlotDurationMin);
  return {
    ...full,
    priceInr: Math.max(1, Math.round(full.priceInr * ratio)),
  };
}

export async function getCourtAvailability(params: {
  courtId: string;
  slotDate: string;
  currentUserId?: string | null;
}): Promise<{
  court: {
    id: string;
    name: string;
    slotDurationMin: number;
    basePriceInr: number;
    capacity: number;
    isIndoor: boolean;
    surfaceType: string | null;
    sportName: string;
    sportEmoji: string;
  };
  venue: {
    id: string;
    name: string;
    timezone: string;
    cancellationPolicy: string;
  };
  stepMinutes: number;
  openMinute: number;
  closeMinute: number;
  isHoliday: boolean;
  slots: ComputedSlot[];
} | null> {
  const court = await prisma.court.findUnique({
    where: { id: params.courtId },
    include: {
      sport: true,
      venue: true,
      pricingRules: { where: { isActive: true } },
    },
  });

  if (!court || !court.isActive || court.venue.status !== "APPROVED") {
    return null;
  }

  const now = new Date();
  const tz = court.venue.timezone || "Asia/Kolkata";
  const { localDate: todayLocal, minutesNow } = getNowInTimezone(tz);

  const holidays = safeJsonParse<string[]>(court.venue.holidays, []);
  const isHoliday = holidays.includes(params.slotDate);

  const openingHoursMap = safeJsonParse<
    Record<string, { open: string; close: string; closed?: boolean }>
  >(court.venue.openingHours, {});
  const dayOfWeek = String(getDayOfWeekForDate(params.slotDate, tz));
  const dayHours = openingHoursMap[dayOfWeek] ?? { open: "06:00", close: "23:00" };

  if (dayHours.closed) {
    return {
      court: {
        id: court.id,
        name: court.name,
        slotDurationMin: court.slotDurationMin,
        basePriceInr: court.basePriceInr,
        capacity: court.capacity,
        isIndoor: court.isIndoor,
        surfaceType: court.surfaceType,
        sportName: court.sport.name,
        sportEmoji: court.sport.emoji,
      },
      venue: {
        id: court.venue.id,
        name: court.venue.name,
        timezone: tz,
        cancellationPolicy: court.venue.cancellationPolicy,
      },
      stepMinutes: ATOMIC_SLOT_STEP_MIN,
      openMinute: 0,
      closeMinute: 0,
      isHoliday: true,
      slots: [],
    };
  }

  const openMin = time24ToMinutes(dayHours.open || "06:00");
  const closeMin = time24ToMinutes(dayHours.close || "23:00");

  const [blockedSlots, bookedSlots, activeLocks] = await Promise.all([
    prisma.blockedSlot.findMany({
      where: { courtId: court.id, slotDate: params.slotDate },
    }),
    prisma.bookingSlot.findMany({
      where: {
        courtId: court.id,
        slotDate: params.slotDate,
        activeSlotKey: { not: null },
      },
    }),
    prisma.slotLock.findMany({
      where: {
        courtId: court.id,
        slotDate: params.slotDate,
        expiresAt: { gt: now },
      },
    }),
  ]);

  const stepMin = ATOMIC_SLOT_STEP_MIN;
  const slots: ComputedSlot[] = [];

  for (let start = openMin; start + stepMin <= closeMin; start += stepMin) {
    const end = start + stepMin;
    const pricing = calculateAtomicBlockPrice(
      court.basePriceInr,
      court.slotDurationMin,
      court.pricingRules,
      params.slotDate,
      start,
      tz,
      stepMin
    );

    const block = blockedSlots.find(
      (b) => start < b.endMinute && end > b.startMinute
    );
    const booked = bookedSlots.find(
      (b) => start < b.endMinute && end > b.startMinute
    );
    const lock = activeLocks.find(
      (l) => start < l.endMinute && end > l.startMinute
    );
    const isPast =
      params.slotDate < todayLocal ||
      (params.slotDate === todayLocal && start <= minutesNow);

    let status: SlotStatus = "AVAILABLE";
    let blockReason: string | null = null;
    let lockedBySelf = false;
    let lockExpiresAt: string | null = null;

    if (isHoliday) {
      status = "BLOCKED";
      blockReason = "Venue Holiday";
    } else if (block) {
      status = "BLOCKED";
      blockReason = block.reason;
    } else if (booked) {
      status = "BOOKED";
    } else if (lock) {
      status = "LOCKED";
      lockedBySelf = Boolean(params.currentUserId && lock.userId === params.currentUserId);
      lockExpiresAt = lock.expiresAt.toISOString();
    } else if (isPast) {
      status = "PAST";
    }

    slots.push({
      startMinute: start,
      endMinute: end,
      label: minutesToTime12(start),
      endLabel: minutesToTime12(end),
      priceInr: pricing.priceInr,
      ruleType: pricing.ruleType,
      ruleName: pricing.ruleName,
      isPeak: pricing.ruleType === "PEAK" || pricing.ruleType === "WEEKEND",
      status,
      lockedBySelf,
      lockExpiresAt,
      blockReason,
    });
  }

  return {
    court: {
      id: court.id,
      name: court.name,
      slotDurationMin: court.slotDurationMin,
      basePriceInr: court.basePriceInr,
      capacity: court.capacity,
      isIndoor: court.isIndoor,
      surfaceType: court.surfaceType,
      sportName: court.sport.name,
      sportEmoji: court.sport.emoji,
    },
    venue: {
      id: court.venue.id,
      name: court.venue.name,
      timezone: tz,
      cancellationPolicy: court.venue.cancellationPolicy,
    },
    stepMinutes: stepMin,
    openMinute: openMin,
    closeMinute: closeMin,
    isHoliday,
    slots,
  };
}

export class SlotConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SlotConflictError";
  }
}

export async function lockSlotsAtomically(params: {
  userId: string;
  courtId: string;
  slotDate: string;
  startMinutes: number[];
  stepMinutes?: number;
}) {
  const stepMin = params.stepMinutes ?? ATOMIC_SLOT_STEP_MIN;
  const uniqueStarts = Array.from(new Set(params.startMinutes)).sort((a, b) => a - b);
  if (uniqueStarts.length === 0) {
    throw new Error("Select at least one slot");
  }

  const setting = await prisma.platformSetting.findUnique({
    where: { id: "default" },
  });
  const lockMinutes = setting?.slotLockMinutes ?? 8;

  const court = await prisma.court.findUnique({
    where: { id: params.courtId },
    include: {
      venue: true,
      pricingRules: { where: { isActive: true } },
    },
  });

  if (!court || !court.isActive || court.venue.status !== "APPROVED") {
    throw new Error("Court or venue is unavailable");
  }

  const tz = court.venue.timezone || "Asia/Kolkata";
  const holidays = safeJsonParse<string[]>(court.venue.holidays, []);
  if (holidays.includes(params.slotDate)) {
    throw new SlotConflictError("Venue is closed on the selected holiday");
  }

  const openingHoursMap = safeJsonParse<
    Record<string, { open: string; close: string; closed?: boolean }>
  >(court.venue.openingHours, {});
  const dayOfWeek = String(getDayOfWeekForDate(params.slotDate, tz));
  const dayHours = openingHoursMap[dayOfWeek] ?? { open: "06:00", close: "23:00" };
  if (dayHours.closed) {
    throw new SlotConflictError("Venue is closed on this day");
  }
  const openMin = time24ToMinutes(dayHours.open || "06:00");
  const closeMin = time24ToMinutes(dayHours.close || "23:00");

  const { localDate: todayLocal, minutesNow } = getNowInTimezone(tz);
  for (const start of uniqueStarts) {
    if (
      params.slotDate < todayLocal ||
      (params.slotDate === todayLocal && start <= minutesNow)
    ) {
      throw new SlotConflictError("Cannot lock slots in the past");
    }
    if (start < openMin || start + stepMin > closeMin) {
      throw new SlotConflictError("Selected time extends beyond venue closing hours");
    }
  }

  const lockGroupId = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + lockMinutes * 60_000);
  const now = new Date();

  try {
    const createdLocks = await prisma.$transaction(async (tx) => {
      // 1. Clean expired locks on this court/date
      await tx.slotLock.deleteMany({
        where: {
          courtId: court.id,
          slotDate: params.slotDate,
          expiresAt: { lte: now },
        },
      });

      // 2. Clean user's own previous uncommitted locks on this court/date
      await tx.slotLock.deleteMany({
        where: {
          courtId: court.id,
          slotDate: params.slotDate,
          userId: params.userId,
        },
      });

      // 3. Verify no blocked slots, active bookings, or other active locks overlap
      const [blocked, existingBookings, activeLocks] = await Promise.all([
        tx.blockedSlot.findMany({
          where: { courtId: court.id, slotDate: params.slotDate },
        }),
        tx.bookingSlot.findMany({
          where: {
            courtId: court.id,
            slotDate: params.slotDate,
            activeSlotKey: { not: null },
          },
        }),
        tx.slotLock.findMany({
          where: {
            courtId: court.id,
            slotDate: params.slotDate,
            expiresAt: { gt: now },
          },
        }),
      ]);

      const locks = [];
      for (const start of uniqueStarts) {
        const end = start + stepMin;

        if (existingBookings.some((b) => start < b.endMinute && end > b.startMinute)) {
          throw new SlotConflictError("One or more selected time slots are already booked");
        }
        if (activeLocks.some((l) => start < l.endMinute && end > l.startMinute)) {
          throw new SlotConflictError(
            "Slot was just locked by another player. Please pick another time."
          );
        }
        if (blocked.some((b) => start < b.endMinute && end > b.startMinute)) {
          throw new SlotConflictError(
            `Slot at ${minutesToTime12(start)} is blocked for maintenance`
          );
        }

        const pricing = court.venue.isFreeBooking
          ? { priceInr: 0, ruleType: "FREE", ruleName: "Free Ground" }
          : calculateAtomicBlockPrice(
              court.basePriceInr,
              court.slotDurationMin,
              court.pricingRules,
              params.slotDate,
              start,
              tz,
              stepMin
            );

        // Unique constraint @@unique([courtId, slotDate, startMinute]) prevents parallel lock race!
        const lock = await tx.slotLock.create({
          data: {
            courtId: court.id,
            userId: params.userId,
            slotDate: params.slotDate,
            startMinute: start,
            endMinute: end,
            lockGroupId,
            priceInr: pricing.priceInr,
            expiresAt,
          },
        });
        locks.push(lock);
      }

      return locks;
    });

    return {
      lockGroupId,
      expiresAt: expiresAt.toISOString(),
      lockMinutes,
      locks: createdLocks,
    };
  } catch (err: unknown) {
    if (err instanceof SlotConflictError) throw err;
    if (
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      (err as { code?: string }).code === "P2002"
    ) {
      throw new SlotConflictError(
        "Slot was just locked by another player. Please pick another time."
      );
    }
    throw err;
  }
}

export async function confirmBookingFromLock(params: {
  lockGroupId: string;
  userId: string;
  couponCode?: string | null;
  notes?: string | null;
  provider: string;
  providerOrderId: string;
  providerPaymentId: string;
  providerSignature?: string | null;
}) {
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    const locks = await tx.slotLock.findMany({
      where: {
        lockGroupId: params.lockGroupId,
        userId: params.userId,
      },
      include: {
        court: { include: { venue: true, sport: true } },
      },
      orderBy: { startMinute: "asc" },
    });

    if (locks.length === 0) {
      throw new SlotConflictError("Slot lock not found or released");
    }

    if (locks.some((l) => l.expiresAt <= now)) {
      await tx.slotLock.deleteMany({ where: { lockGroupId: params.lockGroupId } });
      throw new SlotConflictError("Your slot lock expired. Please re-select slots.");
    }

    const venue = locks[0].court.venue;
    const tz = venue.timezone || "Asia/Kolkata";
    const subtotalInr = locks.reduce((sum, l) => sum + l.priceInr, 0);

    let discountInr = 0;
    let couponId: string | null = null;
    if (params.couponCode) {
      const coupon = await tx.coupon.findUnique({
        where: { code: params.couponCode.trim().toUpperCase() },
      });
      if (
        coupon &&
        coupon.isActive &&
        coupon.validFrom <= now &&
        coupon.validTo >= now &&
        coupon.usedCount < coupon.usageLimit &&
        (!coupon.venueId || coupon.venueId === venue.id) &&
        subtotalInr >= coupon.minOrderInr
      ) {
        couponId = coupon.id;
        discountInr =
          coupon.discountType === "PERCENT"
            ? (subtotalInr * coupon.discountValue) / 100
            : coupon.discountValue;
        if (coupon.maxDiscountInr && discountInr > coupon.maxDiscountInr) {
          discountInr = coupon.maxDiscountInr;
        }
        discountInr = Math.min(subtotalInr, Math.round(discountInr * 100) / 100);
        await tx.coupon.update({
          where: { id: coupon.id },
          data: { usedCount: { increment: 1 } },
        });
      }
    }

    const setting = await tx.platformSetting.findUnique({ where: { id: "default" } });
    const commissionPct = setting?.commissionPercent ?? 10;
    const gstPct = setting?.gstPercent ?? 18;

    const taxable = Math.max(0, subtotalInr - discountInr);
    const gstInr = Math.round(taxable * (gstPct / 100) * 100) / 100;
    const platformFeeInr = Math.round(taxable * (commissionPct / 100) * 100) / 100;
    const totalInr = Math.round((taxable + gstInr) * 100) / 100;

    const suffix = Math.floor(10000 + Math.random() * 89999);
    const bookingCode = `PS-${new Date().getFullYear()}-${suffix}`;
    const invoiceNumber = `INV-${bookingCode}`;
    const qrToken = `qr_${crypto.randomBytes(12).toString("hex")}`;

    const booking = await tx.booking.create({
      data: {
        bookingCode,
        userId: params.userId,
        venueId: venue.id,
        status: "CONFIRMED",
        subtotalInr,
        discountInr,
        gstInr,
        platformFeeInr,
        totalInr,
        couponId,
        qrToken,
        invoiceNumber,
        notes: params.notes ?? null,
        slots: {
          create: locks.map((l) => ({
            courtId: l.courtId,
            slotDate: l.slotDate,
            startMinute: l.startMinute,
            endMinute: l.endMinute,
            startTimeUtc: localSlotToUtc(l.slotDate, l.startMinute, tz),
            endTimeUtc: localSlotToUtc(l.slotDate, l.endMinute, tz),
            priceInr: l.priceInr,
            activeSlotKey: `${l.courtId}:${l.slotDate}:${l.startMinute}`,
          })),
        },
        payments: {
          create: {
            provider: params.provider,
            providerOrderId: params.providerOrderId,
            providerPaymentId: params.providerPaymentId,
            providerSignature: params.providerSignature ?? null,
            amountInr: totalInr,
            status: "CAPTURED",
          },
        },
      },
      include: {
        venue: true,
        slots: { include: { court: { include: { sport: true } } } },
        payments: true,
      },
    });

    await tx.slotLock.deleteMany({
      where: { lockGroupId: params.lockGroupId },
    });

    return booking;
  });
}
