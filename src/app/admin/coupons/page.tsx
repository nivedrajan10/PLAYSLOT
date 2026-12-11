"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { PortalShell } from "@/components/layout/portal-shell";
import { ADMIN_NAV } from "@/components/layout/portal-nav";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

interface CouponRow {
  id: string;
  code: string;
  title: string;
  discountType: string;
  discountValue: number;
  usedCount: number;
  usageLimit: number;
  isActive: boolean;
  venue: { name: string } | null;
}

export default function AdminCouponsPage() {
  const [coupons, setCoupons] = useState<CouponRow[]>([]);
  const [venues, setVenues] = useState<{ id: string; name: string }[]>([]);
  const [venueId, setVenueId] = useState("");
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [discountType, setDiscountType] = useState<"PERCENT" | "FLAT">("PERCENT");
  const [discountValue, setDiscountValue] = useState(15);

  async function load() {
    const [cRes, vRes] = await Promise.all([
      fetch("/api/admin/coupons"),
      fetch("/api/admin/venues"),
    ]);
    if (cRes.ok) {
      const d = await cRes.json();
      setCoupons(d.coupons ?? []);
    }
    if (vRes.ok) {
      const v = await vRes.json();
      setVenues(v.venues ?? []);
      if (v.venues?.[0]) setVenueId((prev) => prev || v.venues[0].id);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/coupons", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ venueId, code, title, discountType, discountValue }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error ?? "Failed to create coupon");
      return;
    }
    toast.success(`Coupon ${code.toUpperCase()} created`);
    setCode("");
    setTitle("");
    load();
  }

  async function toggle(id: string) {
    await fetch("/api/admin/coupons", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    load();
  }

  return (
    <PortalShell
      portalTitle="Venue Coupons & Discounts"
      badgeText="Venue Admin"
      userName="Venue Partner"
      userEmail="admin1@playslot.in"
      navItems={ADMIN_NAV}
      loginHref="/admin/login"
    >
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Create Promo Code</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={create} className="space-y-3">
              <div className="space-y-1">
                <Label>Venue</Label>
                <select
                  value={venueId}
                  onChange={(e) => setVenueId(e.target.value)}
                  className="flex h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
                >
                  {venues.map((v) => (
                    <option key={v.id} value={v.id}>{v.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Code</Label>
                <Input required value={code} onChange={(e) => setCode(e.target.value)} placeholder="WEEKEND15" />
              </div>
              <div className="space-y-1">
                <Label>Offer Title</Label>
                <Input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="15% Off Morning Turf" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label>Type</Label>
                  <select
                    value={discountType}
                    onChange={(e) => setDiscountType(e.target.value as "PERCENT" | "FLAT")}
                    className="flex h-10 w-full rounded-lg border border-input bg-background px-2 text-sm"
                  >
                    <option value="PERCENT">PERCENT (%)</option>
                    <option value="FLAT">FLAT (₹)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Value</Label>
                  <Input type="number" value={discountValue} onChange={(e) => setDiscountValue(Number(e.target.value))} />
                </div>
              </div>
              <Button type="submit" className="w-full">Launch Coupon</Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Active &amp; Past Coupons ({coupons.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {coupons.map((c) => (
              <div key={c.id} className="flex items-center justify-between rounded-xl border border-border p-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-primary">{c.code}</span>
                    <Badge variant={c.isActive ? "default" : "secondary"}>
                      {c.isActive ? "Active" : "Paused"}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {c.title} &bull; {c.venue?.name} &bull; Used {c.usedCount}/{c.usageLimit}
                  </p>
                </div>
                <Button size="sm" variant="outline" onClick={() => toggle(c.id)}>
                  {c.isActive ? "Pause" : "Activate"}
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </PortalShell>
  );
}
