import { formatInTimeZone, fromZonedTime, toZonedTime } from "date-fns-tz";

export function getLocalDateString(date: Date, timezone = "Asia/Kolkata"): string {
  return formatInTimeZone(date, timezone, "yyyy-MM-dd");
}

export function localSlotToUtc(
  slotDate: string,
  minuteOfDay: number,
  timezone = "Asia/Kolkata"
): Date {
  const hours = Math.floor(minuteOfDay / 60);
  const mins = minuteOfDay % 60;
  const hh = String(hours).padStart(2, "0");
  const mm = String(mins).padStart(2, "0");
  return fromZonedTime(`${slotDate}T${hh}:${mm}:00`, timezone);
}

export function getNowInTimezone(timezone = "Asia/Kolkata"): {
  localDate: string;
  minutesNow: number;
} {
  const now = new Date();
  const localDate = formatInTimeZone(now, timezone, "yyyy-MM-dd");
  const zoned = toZonedTime(now, timezone);
  const minutesNow = zoned.getHours() * 60 + zoned.getMinutes();
  return { localDate, minutesNow };
}

export function getDayOfWeekForDate(
  slotDate: string,
  timezone = "Asia/Kolkata"
): number {
  const utc = fromZonedTime(`${slotDate}T12:00:00`, timezone);
  const isoDay = Number(formatInTimeZone(utc, timezone, "i")); // 1=Mon..7=Sun
  return isoDay === 7 ? 0 : isoDay; // 0=Sun..6=Sat
}
