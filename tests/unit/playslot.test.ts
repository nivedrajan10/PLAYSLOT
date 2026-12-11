import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { prisma } from "@/lib/prisma";
import {
  calculateSlotPrice,
  confirmBookingFromLock,
  lockSlotsAtomically,
  SlotConflictError,
} from "@/lib/slots/engine";
import { getDayOfWeekForDate, localSlotToUtc } from "@/lib/timezone";
import { signSessionToken, verifySessionToken } from "@/lib/auth/jwt";

describe("Pricing & Timezone Engine", () => {
  const rules = [
    {
      name: "Peak Evening",
      ruleType: "PEAK",
      daysOfWeek: "[0,1,2,3,4,5,6]",
      startMinute: 18 * 60,
      endMinute: 22 * 60,
      priceInr: null,
      multiplier: 1.25,
      priority: 20,
      isActive: true,
    },
    {
      name: "Afternoon Off-Peak",
      ruleType: "OFF_PEAK",
      daysOfWeek: "[1,2,3,4,5]",
      startMinute: 12 * 60,
      endMinute: 16 * 60,
      priceInr: null,
      multiplier: 0.8,
      priority: 10,
      isActive: true,
    },
  ];

  it("applies peak multiplier during 6PM-10PM", () => {
    const res = calculateSlotPrice(1000, rules, "2026-12-15", 19 * 60, "Asia/Kolkata");
    expect(res.priceInr).toBe(1250);
    expect(res.ruleType).toBe("PEAK");
  });

  it("applies off-peak discount on weekday afternoon", () => {
    // 2026-12-15 is Tuesday (2)
    const res = calculateSlotPrice(1000, rules, "2026-12-15", 13 * 60, "Asia/Kolkata");
    expect(res.priceInr).toBe(800);
    expect(res.ruleType).toBe("OFF_PEAK");
  });

  it("converts Asia/Kolkata local slot to exact UTC timestamp", () => {
    const utc = localSlotToUtc("2026-12-15", 18 * 60, "Asia/Kolkata");
    // 18:00 IST == 12:30 UTC
    expect(utc.toISOString()).toBe("2026-12-15T12:30:00.000Z");
    expect(getDayOfWeekForDate("2026-12-15", "Asia/Kolkata")).toBe(2);
  });
});

describe("JWT & RBAC Token Integrity", () => {
  it("signs and verifies role-scoped session JWT", async () => {
    const token = await signSessionToken({
      sub: "user-123",
      email: "arjun@playslot.in",
      name: "Arjun",
      role: "USER",
      status: "ACTIVE",
    });
    const decoded = await verifySessionToken(token);
    expect(decoded?.sub).toBe("user-123");
    expect(decoded?.role).toBe("USER");
  });
});

describe("Concurrency-Safe Double-Booking Prevention", () => {
  let courtId = "";
  let user1Id = "";
  let user2Id = "";
  const testDate = "2027-06-15";
  const testMinute = 10 * 60;

  beforeAll(async () => {
    const court = await prisma.court.findFirst({
      where: { isActive: true, venue: { status: "APPROVED" } },
    });
    const users = await prisma.user.findMany({
      where: { roleName: "USER", status: "ACTIVE" },
      take: 2,
    });
    if (!court || users.length < 2) {
      throw new Error("Seed data missing for concurrency test");
    }
    courtId = court.id;
    user1Id = users[0].id;
    user2Id = users[1].id;

    // Ensure clean slate for testDate
    await prisma.slotLock.deleteMany({ where: { courtId, slotDate: testDate } });
    await prisma.bookingSlot.deleteMany({ where: { courtId, slotDate: testDate } });
  });

  afterAll(async () => {
    await prisma.slotLock.deleteMany({ where: { courtId, slotDate: testDate } });
    await prisma.bookingSlot.deleteMany({ where: { courtId, slotDate: testDate } });
    await prisma.$disconnect();
  });

  it("allows only ONE winner when two users race to lock the exact same slot", async () => {
    const results = await Promise.allSettled([
      lockSlotsAtomically({
        userId: user1Id,
        courtId,
        slotDate: testDate,
        startMinutes: [testMinute],
      }),
      lockSlotsAtomically({
        userId: user2Id,
        courtId,
        slotDate: testDate,
        startMinutes: [testMinute],
      }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    if (rejected[0].status === "rejected") {
      expect(rejected[0].reason).toBeInstanceOf(SlotConflictError);
    }

    // Confirm the winning lock into a Booking and verify second user still cannot lock
    const winner = fulfilled[0].status === "fulfilled" ? fulfilled[0].value : null;
    expect(winner).not.toBeNull();
    if (!winner) return;

    const winnerUserId = winner.locks[0].userId;
    const loserUserId = winnerUserId === user1Id ? user2Id : user1Id;

    const booking = await confirmBookingFromLock({
      lockGroupId: winner.lockGroupId,
      userId: winnerUserId,
      provider: "MOCK_RAZORPAY",
      providerOrderId: `order_test_${Date.now()}`,
      providerPaymentId: `pay_test_${Date.now()}`,
      providerSignature: "mock_sig_valid",
    });
    expect(booking.status).toBe("CONFIRMED");

    await expect(
      lockSlotsAtomically({
        userId: loserUserId,
        courtId,
        slotDate: testDate,
        startMinutes: [testMinute],
      })
    ).rejects.toThrow(SlotConflictError);
  });
});
