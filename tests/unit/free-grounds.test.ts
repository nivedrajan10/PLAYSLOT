import { describe, it, expect } from "vitest";
import {
  calculateAtomicBlockPrice,
  calculateSlotPrice,
} from "@/lib/slots/engine";

describe("Free Sports Grounds ₹0 Pricing Engine", () => {
  const sampleRules = [
    {
      name: "Evening Peak",
      ruleType: "PEAK",
      daysOfWeek: "[0,1,2,3,4,5,6]",
      startMinute: 18 * 60,
      endMinute: 22 * 60,
      priceInr: 1500,
      multiplier: null,
      priority: 20,
      isActive: true,
    },
  ];

  it("keeps free grounds at ₹0 regardless of peak pricing rules", () => {
    const slot = calculateSlotPrice(0, sampleRules, "2026-12-30", 19 * 60, "Asia/Kolkata");
    expect(slot.priceInr).toBe(0);
    expect(slot.ruleType).toBe("FREE");

    const block = calculateAtomicBlockPrice(
      0,
      60,
      sampleRules,
      "2026-12-30",
      19 * 60,
      "Asia/Kolkata",
      30
    );
    expect(block.priceInr).toBe(0);
    expect(block.ruleType).toBe("FREE");
  });

  it("still computes normal pro-rated prices for paid grounds", () => {
    const block = calculateAtomicBlockPrice(
      1000,
      60,
      [],
      "2026-12-30",
      10 * 60,
      "Asia/Kolkata",
      30
    );
    expect(block.priceInr).toBe(500);
    expect(block.ruleType).toBe("STANDARD");
  });
});
