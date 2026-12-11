"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Calendar, QrCode, Share2, Star, XCircle } from "lucide-react";
import { toast } from "sonner";
import { PublicShell, type ShellUser } from "@/components/layout/public-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Textarea } from "@/components/ui/input";
import {
  formatDurationLabel,
  formatInr,
  minutesToTime12,
  summarizeSlotRanges,
} from "@/lib/utils";

interface BookingItem {
  id: string;
  bookingCode: string;
  status: string;
  totalInr: number;
  qrDataUrl: string;
  venue: {
    id: string;
    name: string;
    slug: string;
    city: string;
    cancellationPolicy: string;
  };
  slots: {
    id: string;
    courtId: string;
    slotDate: string;
    startMinute: number;
    endMinute: number;
    startTimeUtc: string;
    court: { name: string; sport: { name: string; emoji: string } };
  }[];
  refunds: { id: string; amountInr: number; reason: string }[];
  review: { id: string; rating: number; comment: string } | null;
  splitInvites: { id: string; token: string; paidShares: number; totalShares: number }[];
}

export default function MyBookingsPage() {
  const [user, setUser] = useState<ShellUser | null>(null);
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [tab, setTab] = useState<"upcoming" | "past" | "cancelled">("upcoming");
  const [loading, setLoading] = useState(true);

  const [reviewBookingId, setReviewBookingId] = useState<string | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");

  const [rescheduleBooking, setRescheduleBooking] = useState<BookingItem | null>(null);
  const [resDate, setResDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [resHour, setResHour] = useState(19);

  async function load() {
    setLoading(true);
    const [meRes, bRes] = await Promise.all([
      fetch("/api/auth/me"),
      fetch("/api/bookings"),
    ]);
    if (meRes.ok) {
      const m = await meRes.json();
      setUser(m.user ?? null);
    }
    if (bRes.ok) {
      const d = await bRes.json();
      setBookings(d.bookings ?? []);
    }
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  async function handleCancel(id: string) {
    const res = await fetch(`/api/bookings/${id}/cancel`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "Cancelled by player from My Bookings" }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast.error(d.error ?? "Cancellation failed");
      return;
    }
    toast.success(
      d.refundAmountInr > 0
        ? `Cancelled! Refund of ${formatInr(d.refundAmountInr)} (${d.refundPct}%) initiated.`
        : "Booking cancelled."
    );
    load();
  }

  async function submitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!reviewBookingId) return;
    const res = await fetch("/api/reviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bookingId: reviewBookingId, rating, comment }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast.error(d.error ?? "Could not submit review");
      return;
    }
    toast.success("Thanks for reviewing!");
    setReviewBookingId(null);
    setComment("");
    load();
  }

  async function submitReschedule(e: React.FormEvent) {
    e.preventDefault();
    if (!rescheduleBooking || !rescheduleBooking.slots[0]) return;
    const res = await fetch(`/api/bookings/${rescheduleBooking.id}/reschedule`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        courtId: rescheduleBooking.slots[0].courtId,
        slotDate: resDate,
        startMinute: resHour * 60,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast.error(d.error ?? "Reschedule conflict");
      return;
    }
    toast.success("Booking rescheduled!");
    setRescheduleBooking(null);
    load();
  }

  async function createSplit(id: string) {
    const res = await fetch(`/api/bookings/${id}/split`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ totalShares: 4 }),
    });
    if (res.ok) {
      const d = await res.json();
      const url = `${window.location.origin}${d.sharePath}`;
      navigator.clipboard?.writeText(url);
      toast.success("Split link copied to clipboard!");
      load();
    }
  }

  const nowMs = Date.now();
  const filtered = bookings.filter((b) => {
    if (tab === "cancelled") return b.status === "CANCELLED";
    const firstUtc = b.slots[0]?.startTimeUtc
      ? new Date(b.slots[0].startTimeUtc).getTime()
      : 0;
    if (tab === "past") {
      return b.status === "COMPLETED" || b.status === "NO_SHOW" || (b.status === "CONFIRMED" && firstUtc < nowMs);
    }
    return b.status === "CONFIRMED" && firstUtc >= nowMs;
  });

  return (
    <PublicShell user={user}>
      <div className="mx-auto max-w-5xl px-4 sm:px-6 py-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold">
            My Bookings
          </h1>
          <div className="inline-flex rounded-xl border border-border p-1 bg-card">
            {(["upcoming", "past", "cancelled"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`rounded-lg px-4 py-1.5 text-xs font-semibold capitalize transition ${
                  tab === t ? "bg-primary text-primary-foreground" : "text-muted-foreground"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <p className="text-sm text-muted-foreground">Loading your reservations...</p>
        ) : filtered.length === 0 ? (
          <Card className="p-10 text-center space-y-3">
            <Calendar className="h-10 w-10 text-muted-foreground mx-auto" />
            <p className="font-display text-lg font-bold">No {tab} bookings</p>
            <Button asChild>
              <Link href="/explore">Book a Turf or Court</Link>
            </Button>
          </Card>
        ) : (
          <div className="space-y-4">
            {filtered.map((b) => (
              <Card key={b.id}>
                <CardContent className="p-5 flex flex-col md:flex-row justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-primary">
                        {b.bookingCode}
                      </span>
                      <Badge
                        variant={
                          b.status === "CONFIRMED" || b.status === "COMPLETED"
                            ? "default"
                            : b.status === "CANCELLED"
                            ? "destructive"
                            : "warning"
                        }
                      >
                        {b.status}
                      </Badge>
                    </div>
                    <Link
                      href={`/venues/${b.venue.slug}`}
                      className="font-display text-lg font-bold hover:text-primary"
                    >
                      {b.venue.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {b.venue.city} &bull; Total Paid: {formatInr(b.totalInr)}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {summarizeSlotRanges(
                        b.slots.map((s) => ({
                          ...s,
                          priceInr: b.totalInr,
                        }))
                      ).map((g, idx) => (
                        <span
                          key={idx}
                          className="rounded-lg bg-secondary px-2.5 py-1 text-xs font-medium"
                        >
                          {b.slots[0]?.court.sport.emoji} {b.slots[0]?.court.name} &bull;{" "}
                          {g.slotDate} {minutesToTime12(g.startMinute)}–
                          {minutesToTime12(g.endMinute)} ({formatDurationLabel(g.durationMin)})
                        </span>
                      ))}
                    </div>

                    {b.refunds.length > 0 && (
                      <p className="text-xs text-emerald-500 font-medium">
                        Refund processed: {formatInr(b.refunds[0].amountInr)} ({b.refunds[0].reason})
                      </p>
                    )}

                    <div className="flex flex-wrap gap-2 pt-2">
                      {b.status === "CONFIRMED" && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setRescheduleBooking(b)}
                          >
                            Reschedule
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => createSplit(b.id)}
                          >
                            <Share2 className="h-3.5 w-3.5" /> Split / Invite
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => handleCancel(b.id)}
                          >
                            <XCircle className="h-3.5 w-3.5" /> Cancel
                          </Button>
                        </>
                      )}

                      {(b.status === "COMPLETED" || tab === "past") && !b.review && b.status !== "CANCELLED" && (
                        <Button
                          size="sm"
                          onClick={() => setReviewBookingId(b.id)}
                        >
                          <Star className="h-3.5 w-3.5" /> Leave Review
                        </Button>
                      )}
                      {b.review && (
                        <span className="text-xs text-amber-500 font-semibold flex items-center gap-1">
                          <Star className="h-3.5 w-3.5 fill-amber-400" /> Reviewed ({b.review.rating}/5)
                        </span>
                      )}
                    </div>
                  </div>

                  {b.status !== "CANCELLED" && (
                    <div className="flex flex-col items-center justify-center shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={b.qrDataUrl}
                        alt={`QR for ${b.bookingCode}`}
                        className="h-28 w-28 rounded-xl border border-border bg-white p-1"
                      />
                      <span className="text-[10px] text-muted-foreground mt-1 flex items-center gap-1">
                        <QrCode className="h-3 w-3" /> Venue Check-in Pass
                      </span>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Review Modal */}
        {reviewBookingId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <Card className="max-w-md w-full">
              <CardHeader>
                <CardTitle>Rate Your Experience</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={submitReview} className="space-y-3">
                  <div className="flex gap-2">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Button
                        key={n}
                        type="button"
                        size="sm"
                        variant={rating === n ? "default" : "outline"}
                        onClick={() => setRating(n)}
                      >
                        {n} ★
                      </Button>
                    ))}
                  </div>
                  <Textarea
                    required
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Share turf quality, lighting, and check-in experience..."
                  />
                  <div className="flex gap-2 justify-end">
                    <Button type="button" variant="ghost" onClick={() => setReviewBookingId(null)}>
                      Close
                    </Button>
                    <Button type="submit">Submit Review</Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Reschedule Modal */}
        {rescheduleBooking && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <Card className="max-w-md w-full">
              <CardHeader>
                <CardTitle>Reschedule {rescheduleBooking.bookingCode}</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={submitReschedule} className="space-y-3">
                  <Input
                    type="date"
                    value={resDate}
                    onChange={(e) => setResDate(e.target.value)}
                    required
                  />
                  <Input
                    type="number"
                    min={6}
                    max={22}
                    value={resHour}
                    onChange={(e) => setResHour(Number(e.target.value))}
                    required
                  />
                  <div className="flex gap-2 justify-end">
                    <Button type="button" variant="ghost" onClick={() => setRescheduleBooking(null)}>
                      Cancel
                    </Button>
                    <Button type="submit">Confirm New Time</Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </PublicShell>
  );
}
