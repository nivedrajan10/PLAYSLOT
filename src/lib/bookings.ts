export function isBookingUpcomingOrOngoing(
  slots: { endTimeUtc: Date | string }[],
  now = new Date()
): boolean {
  if (slots.length === 0) return false;
  const nowMs = now.getTime();
  return slots.some((s) => new Date(s.endTimeUtc).getTime() > nowMs);
}

export function canAdminCancelBooking(status: string): boolean {
  return status !== "COMPLETED" && status !== "CANCELLED" && status !== "NO_SHOW";
}
