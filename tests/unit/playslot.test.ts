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
    const res = calculateSlotPrice(1000, rules, "2026-12-15", 13 * 60, "Asia/Kolkata");
    expect(res.priceInr).toBe(800);
    expect(res.ruleType).toBe("OFF_PEAK");
  });

  it("converts Asia/Kolkata local slot to exact UTC timestamp", () => {
    const utc = localSlotToUtc("2026-12-15", 18 * 60, "Asia/Kolkata");
    expect(utc.toISOString()).toBe("2026-12-15T12:30:00.000Z");
    expect(getDayOfWeekForDate("2026-12-15", "Asia/Kolkata")).toBe(2);
  });
});

describe("JWT & RBAC Token Integrity", () => {
  it("signs and verifies role-scoped session JWT", async () => {
    const token = await signSessionToken({
      sub: "user-123",
      email: "player@playslot.in",
      name: "Player",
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
  let venueId = "";
  let user1Id = "";
  let user2Id = "";
  const testDate = "2027-06-15";
  const testMinute = 10 * 60;

  beforeAll(async () => {
    const userRole = await prisma.role.upsert({
      where: { name: "USER" },
      update: {},
      create: { name: "USER", description: "Player" },
    });
    const admin = await prisma.user.findFirst({
      where: { roleName: "VENUE_ADMIN", status: "ACTIVE" },
    });
    const sport = await prisma.sport.findFirst({ where: { isActive: true } });
    if (!admin || !sport) {
      throw new Error("Admin or Sport seed missing");
    }

    const u1 = await prisma.user.create({
      data: {
        name: "Test Player 1",
        email: `test_u1_${Date.now()}@playslot.local`,
        roleId: userRole.id,
        roleName: "USER",
        status: "ACTIVE",
      },
    });
    const u2 = await prisma.user.create({
      data: {
        name: "Test Player 2",
        email: `test_u2_${Date.now()}@playslot.local`,
        roleId: userRole.id,
        roleName: "USER",
        status: "ACTIVE",
      },
    });

    const venue = await prisma.venue.create({
      data: {
        ownerId: admin.id,
        name: "Vitest Temp Center",
        slug: `vitest-temp-center-${Date.now()}`,
        description: "Temporary center for concurrency verification",
        address: "Test Road",
        city: "Kochi",
        latitude: 9.9312,
        longitude: 76.2673,
        phone: "+919000000000",
        openingHours: JSON.stringify({
          "0": { open: "06:00", close: "23:00" },
          "1": { open: "06:00", close: "23:00" },
          "2": { open: "06:00", close: "23:00" },
          "3": { open: "06:00", close: "23:00" },
          "4": { open: "06:00", close: "23:00" },
          "5": { open: "06:00", close: "23:00" },
          "6": { open: "06:00", close: "23:00" },
        }),
        status: "APPROVED",
      },
    });

    const court = await prisma.court.create({
      data: {
        venueId: venue.id,
        sportId: sport.id,
        name: "Temp Turf 1",
        slotDurationMin: 60,
        basePriceInr: 1000,
        capacity: 10,
      },
    });

    venueId = venue.id;
    courtId = court.id;
    user1Id = u1.id;
    user2Id = u2.id;
  });

  afterAll(async () => {
    await prisma.slotLock.deleteMany({ where: { courtId } });
    await prisma.bookingSlot.deleteMany({ where: { courtId } });
    await prisma.booking.deleteMany({ where: { venueId } });
    await prisma.court.deleteMany({ where: { id: courtId } });
    await prisma.venue.deleteMany({ where: { id: venueId } });
    await prisma.user.deleteMany({ where: { id: { in: [user1Id, user2Id] } } });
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
