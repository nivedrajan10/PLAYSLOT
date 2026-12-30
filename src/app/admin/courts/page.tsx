"use client";

import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PortalShell } from "@/components/layout/portal-shell";
import { ADMIN_NAV } from "@/components/layout/portal-nav";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { formatInr, minutesToTime12 } from "@/lib/utils";

interface SportOpt {
  id: string;
  name: string;
  emoji: string;
}

interface VenueOpt {
  id: string;
  name: string;
  isFreeBooking?: boolean;
}

interface CourtRow {
  id: string;
  name: string;
  slotDurationMin: number;
  basePriceInr: number;
  capacity: number;
  isIndoor: boolean;
  venue: { id: string; name: string; isFreeBooking?: boolean };
  sport: { id: string; name: string; emoji: string };
  pricingRules: { id: string; name: string; ruleType: string; startMinute: number; endMinute: number; multiplier: number | null; priceInr: number | null }[];
  blockedSlots: { id: string; slotDate: string; startMinute: number; endMinute: number; reason: string }[];
}

export default function AdminCourtsPage() {
  const [courts, setCourts] = useState<CourtRow[]>([]);
  const [venues, setVenues] = useState<VenueOpt[]>([]);
  const [sports, setSports] = useState<SportOpt[]>([]);

  const [venueId, setVenueId] = useState("");
  const [sportId, setSportId] = useState("");
  const [courtName, setCourtName] = useState("");
  const [duration, setDuration] = useState(60);
  const [basePrice, setBasePrice] = useState(1200);
  const [capacity, setCapacity] = useState(10);

  // Pricing rule form
  const [ruleCourtId, setRuleCourtId] = useState("");
  const [ruleName, setRuleName] = useState("Evening Peak");
  const [ruleType, setRuleType] = useState<"PEAK" | "OFF_PEAK" | "WEEKEND">("PEAK");
  const [ruleStartHour, setRuleStartHour] = useState(18);
  const [ruleEndHour, setRuleEndHour] = useState(22);
  const [ruleMultiplier, setRuleMultiplier] = useState(1.25);

  // Blocked slot form
  const [blockCourtId, setBlockCourtId] = useState("");
  const [blockDate, setBlockDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [blockStartHour, setBlockStartHour] = useState(14);
  const [blockEndHour, setBlockEndHour] = useState(15);
  const [blockReason, setBlockReason] = useState("Turf maintenance");

  async function loadAll() {
    const [cRes, vRes, sRes] = await Promise.all([
      fetch("/api/admin/courts"),
      fetch("/api/admin/venues"),
      fetch("/api/sports"),
    ]);
    if (cRes.ok) {
      const cData = await cRes.json();
      const loaded: CourtRow[] = cData.courts ?? [];
      setCourts(loaded);
      const firstPaid = loaded.find((c) => !c.venue.isFreeBooking);
      if (firstPaid) {
        setRuleCourtId((prev) => prev || firstPaid.id);
      }
      if (loaded[0]) {
        setBlockCourtId((prev) => prev || loaded[0].id);
      }
    }
    if (vRes.ok) {
      const vData = await vRes.json();
      setVenues(vData.venues ?? []);
      if (vData.venues?.[0]) setVenueId((prev) => prev || vData.venues[0].id);
    }
    if (sRes.ok) {
      const sData = await sRes.json();
      setSports(sData.sports ?? []);
      if (sData.sports?.[0]) setSportId((prev) => prev || sData.sports[0].id);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  const selectedVenue = venues.find((v) => v.id === venueId);
  const selectedVenueIsFree = Boolean(selectedVenue?.isFreeBooking);
  const paidCourts = courts.filter((c) => !c.venue.isFreeBooking);

  async function createCourt(e: React.FormEvent) {
    e.preventDefault();
    const effectivePrice = selectedVenueIsFree ? 0 : basePrice;
    const res = await fetch("/api/admin/courts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        venueId,
        sportId,
        name: courtName,
        slotDurationMin: duration,
        basePriceInr: effectivePrice,
        capacity,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error ?? "Failed to add court");
      return;
    }
    toast.success(`Added ${courtName}`);
    setCourtName("");
    loadAll();
  }

  async function addPricingRule(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/pricing-rules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        courtId: ruleCourtId,
        name: ruleName,
        ruleType,
        daysOfWeek: ruleType === "WEEKEND" ? [0, 6] : [0, 1, 2, 3, 4, 5, 6],
        startMinute: ruleStartHour * 60,
        endMinute: ruleEndHour * 60,
        multiplier: ruleMultiplier,
      }),
    });
    if (!res.ok) {
      toast.error("Failed to create pricing rule");
      return;
    }
    toast.success("Pricing rule added");
    loadAll();
  }

  async function addBlock(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/blocked-slots", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        courtId: blockCourtId,
        slotDate: blockDate,
        startMinute: blockStartHour * 60,
        endMinute: blockEndHour * 60,
        reason: blockReason,
      }),
    });
    if (!res.ok) {
      toast.error("Failed to block slot");
      return;
    }
    toast.success("Maintenance block created");
    loadAll();
  }

  async function deleteRule(id: string) {
    await fetch(`/api/admin/pricing-rules?id=${id}`, { method: "DELETE" });
    toast.success("Rule removed");
    loadAll();
  }

  async function deleteBlock(id: string) {
    await fetch(`/api/admin/blocked-slots?id=${id}`, { method: "DELETE" });
    toast.success("Block released");
    loadAll();
  }

  return (
    <PortalShell
      portalTitle="Courts, Pricing Rules & Maintenance"
      badgeText="Venue Admin"
      userName="Venue Partner"
      userEmail="admin1@playslot.in"
      navItems={ADMIN_NAV}
      loginHref="/admin/login"
    >
      <div className="space-y-6">
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Add Court */}
          <Card>
            <CardHeader>
              <CardTitle>Add Court / Turf / Net</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={createCourt} className="space-y-3">
                <div className="space-y-1">
                  <Label>Venue</Label>
                  <select
                    value={venueId}
                    onChange={(e) => setVenueId(e.target.value)}
                    className="flex h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
                  >
                    {venues.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} {v.isFreeBooking ? "(Free Ground)" : ""}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Sport</Label>
                  <select
                    value={sportId}
                    onChange={(e) => setSportId(e.target.value)}
                    className="flex h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
                  >
                    {sports.map((s) => (
                      <option key={s.id} value={s.id}>{s.emoji} {s.name}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Court Name</Label>
                  <Input required value={courtName} onChange={(e) => setCourtName(e.target.value)} placeholder="Turf C - 5v5" />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <Label>Duration</Label>
                    <select
                      value={duration}
                      onChange={(e) => setDuration(Number(e.target.value))}
                      className="flex h-10 w-full rounded-lg border border-input bg-background px-2 text-sm"
                    >
                      <option value={30}>30m</option>
                      <option value={60}>60m</option>
                      <option value={90}>90m</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label>Base ₹</Label>
                    <Input
                      type="number"
                      min={selectedVenueIsFree ? 0 : 50}
                      disabled={selectedVenueIsFree}
                      value={selectedVenueIsFree ? 0 : basePrice}
                      onChange={(e) => setBasePrice(Number(e.target.value))}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Cap.</Label>
                    <Input type="number" value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} />
                  </div>
                </div>
                <Button type="submit" className="w-full">
                  <Plus className="h-4 w-4" /> Add Court
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Pricing Rule */}
          <Card>
            <CardHeader>
              <CardTitle>Dynamic Pricing Rule</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={addPricingRule} className="space-y-3">
                <div className="space-y-1">
                  <Label>Court</Label>
                  <select
                    value={ruleCourtId}
                    onChange={(e) => setRuleCourtId(e.target.value)}
                    className="flex h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
                  >
                    {paidCourts.map((c) => (
                      <option key={c.id} value={c.id}>{c.venue.name} — {c.name}</option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label>Rule Name</Label>
                    <Input required value={ruleName} onChange={(e) => setRuleName(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label>Type</Label>
                    <select
                      value={ruleType}
                      onChange={(e) => setRuleType(e.target.value as "PEAK" | "OFF_PEAK" | "WEEKEND")}
                      className="flex h-10 w-full rounded-lg border border-input bg-background px-2 text-sm"
                    >
                      <option value="PEAK">PEAK</option>
                      <option value="OFF_PEAK">OFF_PEAK</option>
                      <option value="WEEKEND">WEEKEND</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <Label>From Hr</Label>
                    <Input type="number" min={6} max={22} value={ruleStartHour} onChange={(e) => setRuleStartHour(Number(e.target.value))} />
                  </div>
                  <div className="space-y-1">
                    <Label>To Hr</Label>
                    <Input type="number" min={7} max={23} value={ruleEndHour} onChange={(e) => setRuleEndHour(Number(e.target.value))} />
                  </div>
                  <div className="space-y-1">
                    <Label>Multiplier</Label>
                    <Input type="number" step="0.05" value={ruleMultiplier} onChange={(e) => setRuleMultiplier(Number(e.target.value))} />
                  </div>
                </div>
                <Button type="submit" variant="outline" className="w-full">
                  Add Pricing Rule
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Maintenance Block */}
          <Card>
            <CardHeader>
              <CardTitle>Block Slot / Maintenance</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={addBlock} className="space-y-3">
                <div className="space-y-1">
                  <Label>Court</Label>
                  <select
                    value={blockCourtId}
                    onChange={(e) => setBlockCourtId(e.target.value)}
                    className="flex h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
                  >
                    {courts.map((c) => (
                      <option key={c.id} value={c.id}>{c.venue.name} — {c.name}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Date</Label>
                  <Input type="date" value={blockDate} onChange={(e) => setBlockDate(e.target.value)} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label>Start Hour</Label>
                    <Input type="number" min={6} max={22} value={blockStartHour} onChange={(e) => setBlockStartHour(Number(e.target.value))} />
                  </div>
                  <div className="space-y-1">
                    <Label>End Hour</Label>
                    <Input type="number" min={7} max={23} value={blockEndHour} onChange={(e) => setBlockEndHour(Number(e.target.value))} />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label>Reason</Label>
                  <Input value={blockReason} onChange={(e) => setBlockReason(e.target.value)} />
                </div>
                <Button type="submit" variant="destructive" className="w-full">
                  Block Time Window
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>

        {/* Courts List */}
        <Card>
          <CardHeader>
            <CardTitle>Configured Courts ({courts.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {courts.map((c) => (
              <div key={c.id} className="rounded-xl border border-border p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span>{c.sport.emoji}</span>
                      <span className="font-semibold">{c.name}</span>
                      <Badge variant="outline">{c.venue.name}</Badge>
                      {c.venue.isFreeBooking && (
                        <Badge variant="solid">FREE GROUND</Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {c.slotDurationMin} min slots &bull;{" "}
                      {c.venue.isFreeBooking || c.basePriceInr === 0
                        ? "Free (₹0)"
                        : `Base ${formatInr(c.basePriceInr)}`}{" "}
                      &bull; Cap {c.capacity}
                    </p>
                  </div>
                </div>

                {c.pricingRules.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {c.pricingRules.map((r) => (
                      <span
                        key={r.id}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-secondary px-2.5 py-1 text-xs"
                      >
                        <strong>{r.ruleType}</strong> {minutesToTime12(r.startMinute)}–{minutesToTime12(r.endMinute)} (x{r.multiplier ?? 1})
                        <button type="button" onClick={() => deleteRule(r.id)} aria-label="Delete rule">
                          <Trash2 className="h-3 w-3 text-destructive" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                {c.blockedSlots.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {c.blockedSlots.map((b) => (
                      <span
                        key={b.id}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-destructive/15 text-destructive px-2.5 py-1 text-xs"
                      >
                        Blocked {b.slotDate} {minutesToTime12(b.startMinute)}–{minutesToTime12(b.endMinute)} ({b.reason})
                        <button type="button" onClick={() => deleteBlock(b.id)} aria-label="Delete block">
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </PortalShell>
  );
}
