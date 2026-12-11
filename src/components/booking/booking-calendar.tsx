"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function toIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function BookingCalendar({
  minDate,
  selectedDate,
  onSelectDate,
  holidays = [],
  closedWeekdays = [],
}: {
  minDate: string;
  selectedDate: string;
  onSelectDate: (isoDate: string) => void;
  holidays?: string[];
  closedWeekdays?: number[];
}) {
  const [minYear, minMonth] = minDate.split("-").map(Number);
  const [selYear, selMonth] = selectedDate.split("-").map(Number);

  const [viewYear, setViewYear] = useState(selYear || minYear);
  const [viewMonth, setViewMonth] = useState((selMonth || minMonth) - 1); // 0-indexed

  const holidaySet = useMemo(() => new Set(holidays), [holidays]);
  const closedSet = useMemo(() => new Set(closedWeekdays), [closedWeekdays]);

  const tomorrowIso = useMemo(() => {
    const d = new Date(`${minDate}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    return d.toISOString().slice(0, 10);
  }, [minDate]);

  const monthTitle = useMemo(() => {
    return new Date(Date.UTC(viewYear, viewMonth, 1)).toLocaleDateString("en-US", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  }, [viewYear, viewMonth]);

  const cells = useMemo(() => {
    const firstDow = new Date(Date.UTC(viewYear, viewMonth, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();
    const result: { day: number; iso: string; dow: number }[] = [];

    for (let i = 0; i < firstDow; i++) {
      result.push({ day: 0, iso: `empty-start-${i}`, dow: i });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const iso = toIsoDate(viewYear, viewMonth, day);
      const dow = new Date(Date.UTC(viewYear, viewMonth, day)).getUTCDay();
      result.push({ day, iso, dow });
    }
    return result;
  }, [viewYear, viewMonth]);

  const canGoPrev =
    viewYear > minYear || (viewYear === minYear && viewMonth > minMonth - 1);

  function prevMonth() {
    if (!canGoPrev) return;
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function nextMonth() {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  return (
    <div className="rounded-2xl border border-border bg-background/70 p-4 space-y-3">
      {/* Quick Shortcuts + Month Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setViewYear(minYear);
              setViewMonth(minMonth - 1);
              onSelectDate(minDate);
            }}
            className={cn(
              "rounded-lg border px-2.5 py-1 text-xs font-semibold transition",
              selectedDate === minDate
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border hover:border-primary/50"
            )}
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => {
              const [ty, tm] = tomorrowIso.split("-").map(Number);
              setViewYear(ty);
              setViewMonth(tm - 1);
              onSelectDate(tomorrowIso);
            }}
            className={cn(
              "rounded-lg border px-2.5 py-1 text-xs font-semibold transition",
              selectedDate === tomorrowIso
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border hover:border-primary/50"
            )}
          >
            Tomorrow
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={prevMonth}
            disabled={!canGoPrev}
            aria-label="Previous month"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-border hover:bg-muted disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[130px] text-center font-display text-sm font-bold">
            {monthTitle}
          </span>
          <button
            type="button"
            onClick={nextMonth}
            aria-label="Next month"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-border hover:bg-muted"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Weekday Header */}
      <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-muted-foreground">
        {WEEKDAYS.map((w) => (
          <div key={w} className="py-1">
            {w}
          </div>
        ))}
      </div>

      {/* Days Grid */}
      <div className="grid grid-cols-7 gap-1">
        {cells.map((cell) => {
          if (cell.day === 0) {
            return <div key={cell.iso} className="h-9" />;
          }
          const isPast = cell.iso < minDate;
          const isHoliday = holidaySet.has(cell.iso);
          const isClosed = closedSet.has(cell.dow);
          const disabled = isPast || isHoliday || isClosed;
          const isSelected = cell.iso === selectedDate;
          const isToday = cell.iso === minDate;

          return (
            <button
              key={cell.iso}
              type="button"
              disabled={disabled}
              onClick={() => onSelectDate(cell.iso)}
              title={
                isHoliday
                  ? "Venue Holiday"
                  : isClosed
                  ? "Venue Closed"
                  : cell.iso
              }
              className={cn(
                "relative flex h-9 items-center justify-center rounded-lg text-xs font-semibold transition",
                isSelected
                  ? "bg-primary text-primary-foreground shadow-sm ring-2 ring-primary/30"
                  : disabled
                  ? "text-muted-foreground/35 cursor-not-allowed line-through"
                  : isToday
                  ? "border border-primary/60 text-primary hover:bg-primary/15"
                  : "hover:bg-primary/15 hover:text-primary"
              )}
            >
              {cell.day}
            </button>
          );
        })}
      </div>
    </div>
  );
}
