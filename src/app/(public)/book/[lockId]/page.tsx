"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, CreditCard, Lock, Share2, ShieldCheck, Timer, TicketPercent } from "lucide-react";
import { toast } from "sonner";
import { PublicShell, type ShellUser } from "@/components/layout/public-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  formatDurationLabel,
  formatInr,
  minutesToTime12,
  summarizeSlotRanges,
} from "@/lib/utils";

interface LockPayload {
  lockGroupId: string;
  expiresAt: string;
  venue: {
    id: string;
    name: string;
    slug: string;
    city: string;
    address: string;
    isFreeBooking?: boolean;
  };
  court: { id: string; name: string; sport: { name: string; emoji: string } };
  locks: { id: string; slotDate: string; startMinute: number; endMinute: number; priceInr: number }[];
  pricing: { subtotalInr: number; gstPercent: number; gstInr: number; totalInr: number };
}

export default function CheckoutBookPage({
  params,
}: {
  params: Promise<{ lockId: string }>;
}) {
  const { lockId } = use(params);
  const router = useRouter();
  const [user, setUser] = useState<ShellUser | null>(null);
  const [data, setData] = useState<LockPayload | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);

  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discountInr: number; title: string } | null>(null);
  const [notes, setNotes] = useState("");

  const [paying, setPaying] = useState(false);
  const [mockOrder, setMockOrder] = useState<{ orderId: string; amountPaise: number } | null>(null);
  const [confirmed, setConfirmed] = useState<{
    booking: { id: string; bookingCode: string; totalInr: number };
    qrDataUrl: string;
  } | null>(null);
  const [splitLink, setSplitLink] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : { user: null }))
      .then((d) => setUser(d.user ?? null));

    fetch(`/api/slots/lock?lockGroupId=${encodeURIComponent(lockId)}`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) {
          setErrorMsg(d.error ?? "Slot lock expired");
          return;
        }
        setData(d);
        setSecondsLeft(
          Math.max(0, Math.floor((new Date(d.expiresAt).getTime() - Date.now()) / 1000))
        );
      });
  }, [lockId]);

  useEffect(() => {
    if (!data || confirmed) return;
    const t = setInterval(() => {
      const rem = Math.max(
        0,
        Math.floor((new Date(data.expiresAt).getTime() - Date.now()) / 1000)
      );
      setSecondsLeft(rem);
      if (rem === 0) {
        setErrorMsg("Your 8-minute slot hold expired. Slots were released automatically.");
      }
    }, 1000);
    return () => clearInterval(t);
  }, [data, confirmed]);

  async function applyCoupon() {
    if (!data || !couponInput.trim()) return;
    const res = await fetch("/api/coupons/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: couponInput,
        venueId: data.venue.id,
        subtotalInr: data.pricing.subtotalInr,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast.error(d.error ?? "Coupon not applicable");
      return;
    }
    setAppliedCoupon({ code: d.code, discountInr: d.discountInr, title: d.title });
    toast.success(`Applied ${d.code}: -${formatInr(d.discountInr)}`);
  }

  async function startPayment() {
    if (!data) return;
    setPaying(true);
    try {
      const res = await fetch("/api/payments/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lockGroupId: lockId,
          couponCode: appliedCoupon?.code ?? null,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        toast.error(d.error ?? "Could not start payment");
        return;
      }

      if (d.order.isMock) {
        setMockOrder({ orderId: d.order.orderId, amountPaise: d.order.amountPaise });
      } else {
        // Real Razorpay Checkout script integration when keys are configured
        const options = {
          key: d.order.keyId,
          amount: d.order.amountPaise,
          currency: d.order.currency,
          name: "PlaySlot",
          description: data.venue.name,
          order_id: d.order.orderId,
          handler: async (resp: {
            razorpay_order_id: string;
            razorpay_payment_id: string;
            razorpay_signature: string;
          }) => {
            await verifyPayment(
              resp.razorpay_order_id,
              resp.razorpay_payment_id,
              resp.razorpay_signature
            );
          },
        };
        const w = window as unknown as { Razorpay?: new (o: unknown) => { open: () => void } };
        if (w.Razorpay) {
          new w.Razorpay(options).open();
        } else {
          setMockOrder({ orderId: d.order.orderId, amountPaise: d.order.amountPaise });
        }
      }
    } finally {
      setPaying(false);
    }
  }

  async function verifyPayment(orderId: string, paymentId: string, signature: string) {
    setPaying(true);
    try {
      const res = await fetch("/api/payments/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lockGroupId: lockId,
          orderId,
          paymentId,
          signature,
          couponCode: appliedCoupon?.code ?? null,
          notes,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        toast.error(d.error ?? "Payment verification failed");
        return;
      }
      setMockOrder(null);
      setConfirmed({ booking: d.booking, qrDataUrl: d.qrDataUrl });
      toast.success("Booking confirmed!");
    } finally {
      setPaying(false);
    }
  }

  async function confirmFreeBooking() {
    if (!data) return;
    setPaying(true);
    try {
      const res = await fetch("/api/bookings/confirm-free", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lockGroupId: lockId,
          notes,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        toast.error(d.error ?? "Could not confirm free booking");
        return;
      }
      setConfirmed({ booking: d.booking, qrDataUrl: d.qrDataUrl });
      toast.success("Free ground booking confirmed!");
    } finally {
      setPaying(false);
    }
  }

  async function releaseLock() {
    await fetch(`/api/slots/lock?lockGroupId=${encodeURIComponent(lockId)}`, {
      method: "DELETE",
    });
    toast.info("Slot hold released");
    router.push(data ? `/venues/${data.venue.slug}` : "/explore");
  }

  async function createSplitLink() {
    if (!confirmed) return;
    const res = await fetch(`/api/bookings/${confirmed.booking.id}/split`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ totalShares: 4 }),
    });
    if (res.ok) {
      const d = await res.json();
      const url = `${window.location.origin}${d.sharePath}`;
      setSplitLink(url);
      toast.success("Split invite link created!");
    }
  }

  const isFree = Boolean(data?.venue.isFreeBooking);
  const discount = isFree ? 0 : appliedCoupon?.discountInr ?? 0;
  const subtotal = isFree ? 0 : data?.pricing.subtotalInr ?? 0;
  const gstPct = isFree ? 0 : data?.pricing.gstPercent ?? 18;
  const taxable = Math.max(0, subtotal - discount);
  const gstInr = isFree ? 0 : Math.round(taxable * (gstPct / 100) * 100) / 100;
  const grandTotal = isFree ? 0 : Math.round((taxable + gstInr) * 100) / 100;

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(secondsLeft % 60).padStart(2, "0");

  return (
    <PublicShell user={user}>
      <div className="mx-auto max-w-3xl px-4 py-8 space-y-6">
        {confirmed ? (
          <Card className="border-primary/50">
            <CardHeader className="text-center items-center">
              <CheckCircle2 className="h-12 w-12 text-primary mb-2" />
              <CardTitle className="text-2xl">Booking Confirmed!</CardTitle>
              <p className="text-sm text-muted-foreground">
                Booking ID: <strong className="text-foreground">{confirmed.booking.bookingCode}</strong>
              </p>
            </CardHeader>
            <CardContent className="flex flex-col items-center space-y-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={confirmed.qrDataUrl}
                alt="Booking Entry QR Code"
                className="h-48 w-48 rounded-2xl border border-border bg-white p-2"
              />
              <p className="text-xs text-muted-foreground text-center max-w-sm">
                Show this QR pass at {data?.venue.name} reception for instant check-in.
              </p>
              <div className="flex flex-wrap gap-2 justify-center">
                <Button asChild>
                  <Link href="/bookings">View My Bookings</Link>
                </Button>
                {confirmed.booking.totalInr > 0 && (
                  <Button variant="outline" onClick={createSplitLink}>
                    <Share2 className="h-4 w-4" /> Split Cost / Invite Friends
                  </Button>
                )}
              </div>
              {splitLink && (
                <div className="w-full rounded-xl bg-muted p-3 text-xs flex items-center justify-between gap-2">
                  <span className="truncate font-mono">{splitLink}</span>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      navigator.clipboard.writeText(splitLink);
                      toast.success("Copied invite link");
                    }}
                  >
                    Copy
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        ) : errorMsg ? (
          <Card className="text-center p-8 space-y-4">
            <Timer className="h-10 w-10 text-destructive mx-auto" />
            <h2 className="font-display text-xl font-bold">{errorMsg}</h2>
            <Button asChild>
              <Link href="/explore">Find Available Slots</Link>
            </Button>
          </Card>
        ) : !data ? (
          <Card className="p-8 text-center text-sm text-muted-foreground">
            Loading reserved slot details...
          </Card>
        ) : (
          <>
            {/* Countdown Banner */}
            <div className="flex items-center justify-between rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Lock className="h-4 w-4 text-amber-500" />
                <span>Slots Exclusively Held for You</span>
              </div>
              <Badge variant="warning" className="font-mono text-sm">
                {mins}:{secs}
              </Badge>
            </div>

            <div className="grid gap-6 md:grid-cols-5">
              <Card className="md:col-span-3">
                <CardHeader>
                  <CardTitle>{data.venue.name}</CardTitle>
                  <p className="text-xs text-muted-foreground">
                    {data.court.sport.emoji} {data.court.name} &bull; {data.venue.city}
                  </p>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    {summarizeSlotRanges(data.locks).map((g, idx) => (
                      <div
                        key={idx}
                        className="flex justify-between rounded-xl border border-border px-3 py-2.5 text-sm"
                      >
                        <span>
                          {g.slotDate} &bull; {minutesToTime12(g.startMinute)} –{" "}
                          {minutesToTime12(g.endMinute)} ({formatDurationLabel(g.durationMin)})
                        </span>
                        <span className="font-semibold">
                          {isFree || g.priceInr === 0 ? "Free (₹0)" : formatInr(g.priceInr)}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Coupon (Paid Venues Only) */}
                  {!isFree && (
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <TicketPercent className="h-4 w-4 text-muted-foreground absolute left-3 top-3" />
                        <Input
                          value={couponInput}
                          onChange={(e) => setCouponInput(e.target.value)}
                          placeholder="Promo code (try PLAY20)"
                          className="pl-9 uppercase"
                        />
                      </div>
                      <Button type="button" variant="outline" onClick={applyCoupon}>
                        Apply
                      </Button>
                    </div>
                  )}

                  <Input
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={
                      isFree
                        ? "Optional note for ground coordinator..."
                        : "Optional note for venue (e.g. need 2 rental rackets)"
                    }
                  />
                </CardContent>
              </Card>

              <Card className="md:col-span-2 h-fit">
                <CardHeader>
                  <CardTitle>{isFree ? "Free Ground Pass" : "Price Breakdown"}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  {isFree ? (
                    <>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Ground Fee</span>
                        <span className="font-medium text-primary">Free (₹0)</span>
                      </div>
                      <div className="flex justify-between font-display text-lg font-bold border-t border-border pt-2">
                        <span>Total Payable</span>
                        <span className="text-primary">₹0 (Free)</span>
                      </div>

                      <Button
                        className="w-full"
                        size="lg"
                        disabled={paying}
                        onClick={confirmFreeBooking}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        {paying ? "Confirming..." : "Confirm Free Booking"}
                      </Button>
                    </>
                  ) : (
                    <>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Subtotal</span>
                        <span>{formatInr(subtotal)}</span>
                      </div>
                      {discount > 0 && (
                        <div className="flex justify-between text-primary font-medium">
                          <span>Coupon ({appliedCoupon?.code})</span>
                          <span>-{formatInr(discount)}</span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">GST ({gstPct}%)</span>
                        <span>{formatInr(gstInr)}</span>
                      </div>
                      <div className="flex justify-between font-display text-lg font-bold border-t border-border pt-2">
                        <span>Total Payable</span>
                        <span className="text-primary">{formatInr(grandTotal)}</span>
                      </div>

                      <Button
                        className="w-full"
                        size="lg"
                        disabled={paying}
                        onClick={startPayment}
                      >
                        <CreditCard className="h-4 w-4" />
                        {paying ? "Processing..." : `Pay ${formatInr(grandTotal)}`}
                      </Button>
                    </>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="w-full text-muted-foreground"
                    onClick={releaseLock}
                  >
                    Cancel &amp; Release Hold
                  </Button>
                  <p className="text-[11px] text-muted-foreground flex items-center gap-1 justify-center">
                    <ShieldCheck className="h-3.5 w-3.5 text-primary" />{" "}
                    {isFree
                      ? "Instant QR Pass • Zero Payment Required"
                      : "Secured by Razorpay Test Gateway"}
                  </p>
                </CardContent>
              </Card>
            </div>

            {/* Built-in Test Mode Razorpay Simulator Modal */}
            {mockOrder && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
                <Card className="max-w-md w-full border-primary">
                  <CardHeader>
                    <Badge className="w-fit mb-1">Razorpay Test Mode Gateway</Badge>
                    <CardTitle>Complete Test Payment</CardTitle>
                    <p className="text-xs text-muted-foreground">
                      Order ID: <span className="font-mono">{mockOrder.orderId}</span> &bull;{" "}
                      {formatInr(mockOrder.amountPaise / 100)}
                    </p>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <Button
                      className="w-full"
                      size="lg"
                      disabled={paying}
                      onClick={() =>
                        verifyPayment(
                          mockOrder.orderId,
                          `pay_mock_${Date.now()}`,
                          "mock_sig_valid"
                        )
                      }
                    >
                      Simulate Payment Success (UPI / Card)
                    </Button>
                    <Button
                      variant="destructive"
                      className="w-full"
                      onClick={() => {
                        setMockOrder(null);
                        toast.error("Payment cancelled. Your slot hold remains active until timer ends.");
                      }}
                    >
                      Simulate Payment Failure
                    </Button>
                  </CardContent>
                </Card>
              </div>
            )}
          </>
        )}
      </div>
    </PublicShell>
  );
}
