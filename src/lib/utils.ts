import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatInr(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount);
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function minutesToTime24(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function minutesToTime12(minutes: number): string {
  const h24 = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  const period = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${period}`;
}

export function time24ToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr ?? 0);
  const m = Number(mStr ?? 0);
  return h * 60 + m;
}

export function formatDurationLabel(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (m === 0) return h === 1 ? "1 hr" : `${h} hrs`;
  return `${h}h ${m}m`;
}

export function summarizeSlotRanges<
  T extends { slotDate: string; startMinute: number; endMinute: number; priceInr: number }
>(slots: T[]): { slotDate: string; startMinute: number; endMinute: number; durationMin: number; priceInr: number }[] {
  if (slots.length === 0) return [];
  const sorted = [...slots].sort((a, b) =>
    a.slotDate !== b.slotDate
      ? a.slotDate.localeCompare(b.slotDate)
      : a.startMinute - b.startMinute
  );
  const groups: { slotDate: string; startMinute: number; endMinute: number; durationMin: number; priceInr: number }[] = [];
  for (const s of sorted) {
    const last = groups[groups.length - 1];
    if (last && last.slotDate === s.slotDate && last.endMinute === s.startMinute) {
      last.endMinute = s.endMinute;
      last.durationMin = last.endMinute - last.startMinute;
      last.priceInr += s.priceInr;
    } else {
      groups.push({
        slotDate: s.slotDate,
        startMinute: s.startMinute,
        endMinute: s.endMinute,
        durationMin: s.endMinute - s.startMinute,
        priceInr: s.priceInr,
      });
    }
  }
  return groups;
}

export function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}
