import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { PortalShell } from "@/components/layout/portal-shell";
import { ADMIN_NAV } from "@/components/layout/portal-nav";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RevenueBarChart, BookingsAreaChart } from "@/components/charts/analytics-charts";
import { formatInr, minutesToTime12 } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function VenueAdminDashboardPage() {
  const user = await getSessionUser();
  if (!user || user.role !== "VENUE_ADMIN") {
    redirect("/admin/login");
  }

  const [venues, bookings] = await Promise.all([
    prisma.venue.findMany({
      where: { ownerId: user.id },
      include: { _count: { select: { courts: true, bookings: true } } },
    }),
    prisma.booking.findMany({
      where: { venue: { ownerId: user.id } },
      include: {
        venue: { select: { name: true } },
        slots: true,
      },
    }),
  ]);

  const confirmedBookings = bookings.filter(
    (b) => b.status === "CONFIRMED" || b.status === "COMPLETED"
  );
  const grossRevenue = confirmedBookings.reduce((sum, b) => sum + b.totalInr, 0);
  const netEarnings = confirmedBookings.reduce(
    (sum, b) => sum + (b.totalInr - b.platformFeeInr),
    0
  );

  const venueChartMap = new Map<string, { label: string; revenue: number }>();
  const peakMap = new Map<number, number>();
  for (const v of venues) {
    venueChartMap.set(v.name, { label: v.name.slice(0, 16), revenue: 0 });
  }
  for (const b of confirmedBookings) {
    const cur = venueChartMap.get(b.venue.name) ?? {
      label: b.venue.name.slice(0, 16),
      revenue: 0,
    };
    cur.revenue += Math.round(b.totalInr - b.platformFeeInr);
    venueChartMap.set(b.venue.name, cur);
    for (const s of b.slots) {
      const hr = Math.floor(s.startMinute / 60) * 60;
      peakMap.set(hr, (peakMap.get(hr) ?? 0) + 1);
    }
  }

  const peakChartData = Array.from(peakMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([m, count]) => ({ label: minutesToTime12(m), bookings: count }));

  return (
    <PortalShell
      portalTitle="Venue Partner Overview"
      badgeText="Venue Admin"
      userName={user.name}
      userEmail={user.email}
      navItems={ADMIN_NAV}
      loginHref="/admin/login"
    >
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Managed Venues
              </CardTitle>
            </CardHeader>
            <CardContent className="text-3xl font-display font-bold">
              {venues.length}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Confirmed Bookings
              </CardTitle>
            </CardHeader>
            <CardContent className="text-3xl font-display font-bold">
              {confirmedBookings.length}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Gross Revenue
              </CardTitle>
            </CardHeader>
            <CardContent className="text-3xl font-display font-bold text-primary">
              {formatInr(grossRevenue)}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Net Earnings
              </CardTitle>
            </CardHeader>
            <CardContent className="text-3xl font-display font-bold">
              {formatInr(netEarnings)}
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Net Revenue by Venue (INR)</CardTitle>
            </CardHeader>
            <CardContent>
              <RevenueBarChart data={Array.from(venueChartMap.values())} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Peak Hours Occupancy</CardTitle>
            </CardHeader>
            <CardContent>
              <BookingsAreaChart data={peakChartData} />
            </CardContent>
          </Card>
        </div>
      </div>
    </PortalShell>
  );
}
