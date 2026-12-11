"use client";

import { useEffect, useState } from "react";
import { PortalShell } from "@/components/layout/portal-shell";
import { ADMIN_NAV } from "@/components/layout/portal-nav";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RevenueBarChart, BookingsAreaChart } from "@/components/charts/analytics-charts";
import { formatInr } from "@/lib/utils";

export default function AdminPayoutsPage() {
  const [summary, setSummary] = useState({
    grossInr: 0,
    gstInr: 0,
    commissionInr: 0,
    refundedInr: 0,
    netPayoutInr: 0,
    totalPaidBookings: 0,
  });
  const [byVenue, setByVenue] = useState<{ label: string; revenue: number }[]>([]);
  const [peakHours, setPeakHours] = useState<{ label: string; bookings: number }[]>([]);

  useEffect(() => {
    fetch("/api/admin/payouts")
      .then((r) => r.json())
      .then((d) => {
        if (d.summary) setSummary(d.summary);
        setByVenue(d.byVenue ?? []);
        setPeakHours(d.peakHours ?? []);
      });
  }, []);

  return (
    <PortalShell
      portalTitle="Earnings, Payouts & Peak Hours"
      badgeText="Venue Admin"
      userName="Venue Partner"
      userEmail="admin1@playslot.in"
      navItems={ADMIN_NAV}
      loginHref="/admin/login"
    >
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs text-muted-foreground">Gross Collected</CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-display font-bold">{formatInr(summary.grossInr)}</CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs text-muted-foreground">Platform Commission</CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-display font-bold text-amber-500">-{formatInr(summary.commissionInr)}</CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs text-muted-foreground">Refunds Issued</CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-display font-bold text-destructive">-{formatInr(summary.refundedInr)}</CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs text-muted-foreground">Net Payout</CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-display font-bold text-primary">{formatInr(summary.netPayoutInr)}</CardContent>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Net Earnings by Venue (INR)</CardTitle>
            </CardHeader>
            <CardContent>
              <RevenueBarChart data={byVenue} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Occupancy by Hour of Day</CardTitle>
            </CardHeader>
            <CardContent>
              <BookingsAreaChart data={peakHours} />
            </CardContent>
          </Card>
        </div>
      </div>
    </PortalShell>
  );
}
