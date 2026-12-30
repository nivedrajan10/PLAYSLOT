"use client";

import { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { PortalShell } from "@/components/layout/portal-shell";
import { ADMIN_NAV } from "@/components/layout/portal-nav";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { canAdminCancelBooking, isBookingUpcomingOrOngoing } from "@/lib/bookings";
import {
  formatDurationLabel,
  formatInr,
  minutesToTime12,
  summarizeSlotRanges,
} from "@/lib/utils";

interface BookingRow {
  id: string;
  bookingCode: string;
  status: string;
  totalInr: number;
  user: { name: string; email: string; phone: string | null };
  venue: { name: string; isFreeBooking?: boolean };
  slots: {
    id: string;
    slotDate: string;
    startMinute: number;
    endMinute: number;
    endTimeUtc: string;
    court: { name: string; sport: { emoji: string } };
  }[];
}

export default function AdminBookingsPage() {
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [nowTick, setNowTick] = useState(() => new Date());

  async function load() {
    const res = await fetch("/api/admin/bookings");
    if (res.ok) {
      const data = await res.json();
      setBookings(data.bookings ?? []);
      setNowTick(new Date());
    }
  }

  useEffect(() => {
    load();
    const timer = setInterval(() => setNowTick(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);

  async function act(bookingId: string, action: "CONFIRM" | "CANCEL" | "NO_SHOW" | "COMPLETE") {
    const res = await fetch("/api/admin/bookings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bookingId, action }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      toast.error(d.error ?? "Failed to update booking");
      return;
    }
    toast.success(
      action === "COMPLETE"
        ? "Marked as Played"
        : action === "CANCEL"
        ? "Booking cancelled"
        : `Booking updated (${action})`
    );
    load();
  }

  const activeBookings = bookings.filter((b) =>
    isBookingUpcomingOrOngoing(b.slots, nowTick)
  );

  return (
    <PortalShell
      portalTitle="Venue Bookings Calendar"
      badgeText="Venue Admin"
      userName="Venue Partner"
      userEmail="admin1@playslot.in"
      navItems={ADMIN_NAV}
      loginHref="/admin/login"
    >
      <Card>
        <CardHeader>
          <CardTitle>Active Reservations ({activeBookings.length})</CardTitle>
          <p className="text-xs text-muted-foreground">
            Reservations whose booked date and end time have passed are automatically hidden.
          </p>
        </CardHeader>
        <CardContent className="space-y-3">
          {activeBookings.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-10 text-center space-y-1.5">
              <p className="font-semibold text-sm">No active or upcoming reservations</p>
              <p className="text-xs text-muted-foreground">
                Upcoming slot reservations will appear here until their play time ends.
              </p>
            </div>
          ) : (
            activeBookings.map((b) => {
              const showActions = canAdminCancelBooking(b.status);
              const isFree = Boolean(b.venue.isFreeBooking) || b.totalInr === 0;
              return (
                <div
                  key={b.id}
                  className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-xl border border-border p-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold">{b.bookingCode}</span>
                      <Badge
                        variant={
                          b.status === "CONFIRMED" || b.status === "COMPLETED"
                            ? "default"
                            : b.status === "CANCELLED"
                            ? "destructive"
                            : "warning"
                        }
                      >
                        {b.status === "COMPLETED" ? "PLAYED" : b.status}
                      </Badge>
                      <span className="font-semibold text-sm">{b.venue.name}</span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Player: {b.user.name} ({b.user.email}) &bull;{" "}
                      {isFree ? "Free (₹0)" : `Total: ${formatInr(b.totalInr)}`}
                    </p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {summarizeSlotRanges(
                        b.slots.map((s) => ({ ...s, priceInr: b.totalInr }))
                      ).map((g, idx) => (
                        <span
                          key={idx}
                          className="rounded-md bg-secondary px-2 py-0.5 text-xs font-medium"
                        >
                          {b.slots[0]?.court.sport.emoji} {b.slots[0]?.court.name} &bull; {g.slotDate}{" "}
                          {minutesToTime12(g.startMinute)}–{minutesToTime12(g.endMinute)} (
                          {formatDurationLabel(g.durationMin)})
                        </span>
                      ))}
                    </div>
                  </div>

                  {showActions ? (
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" onClick={() => act(b.id, "COMPLETE")}>
                        Mark Played
                      </Button>
                      {b.status === "CONFIRMED" && (
                        <Button size="sm" variant="outline" onClick={() => act(b.id, "NO_SHOW")}>
                          No-Show
                        </Button>
                      )}
                      <Button size="sm" variant="destructive" onClick={() => act(b.id, "CANCEL")}>
                        {isFree ? "Cancel" : "Cancel & Refund"}
                      </Button>
                    </div>
                  ) : b.status === "COMPLETED" ? (
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
                      <CheckCircle2 className="h-4 w-4" /> Played
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </PortalShell>
  );
}
