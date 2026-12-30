import { describe, it, expect } from "vitest";
import {
  canAdminCancelBooking,
  isBookingUpcomingOrOngoing,
} from "@/lib/bookings";
import { localSlotToUtc } from "@/lib/timezone";

describe("Venue Booking Calendar Visibility & Played Rules", () => {
  it("hides booking after booked slot date and end time has passed", () => {
    // Booked on 14th December 2026 9:00 PM to 10:00 PM IST
    const endUtc = localSlotToUtc("2026-12-14", 22 * 60, "Asia/Kolkata"); // 2026-12-14T16:30:00.000Z

    // At 9:30 PM IST (during the game): still visible
    const duringGame = new Date("2026-12-14T16:00:00.000Z");
    expect(isBookingUpcomingOrOngoing([{ endTimeUtc: endUtc }], duringGame)).toBe(true);

    // At 10:01 PM IST (1 minute after end time): hidden
    const afterGame = new Date("2026-12-14T16:31:00.000Z");
    expect(isBookingUpcomingOrOngoing([{ endTimeUtc: endUtc }], afterGame)).toBe(false);
  });

  it("disallows cancel and refund once booking is marked played (COMPLETED)", () => {
    expect(canAdminCancelBooking("CONFIRMED")).toBe(true);
    expect(canAdminCancelBooking("COMPLETED")).toBe(false);
    expect(canAdminCancelBooking("CANCELLED")).toBe(false);
    expect(canAdminCancelBooking("NO_SHOW")).toBe(false);
  });
});
