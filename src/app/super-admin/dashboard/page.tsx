import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { PortalShell } from "@/components/layout/portal-shell";
import { SUPER_ADMIN_NAV } from "@/components/layout/portal-nav";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatInr } from "@/lib/utils";
import { RevenueBarChart, BookingsAreaChart } from "@/components/charts/analytics-charts";

export const dynamic = "force-dynamic";

export default async function SuperAdminDashboardPage() {
  const user = await getSessionUser();
  if (!user || user.role !== "SUPER_ADMIN") {
    redirect("/super-admin/login");
  }

  const [pendingAdmins, pendingVenues, totalUsers, activeSports, bookings, venues] =
    await Promise.all([
      prisma.user.count({ where: { roleName: "VENUE_ADMIN", status: "PENDING_APPROVAL" } }),
      prisma.venue.count({ where: { status: "PENDING" } }),
      prisma.user.count(),
      prisma.sport.count({ where: { isActive: true } }),
      prisma.booking.findMany({
        include: {
          venue: { select: { city: true } },
        },
        orderBy: { createdAt: "asc" },
      }),
      prisma.venue.findMany({ where: { status: "APPROVED" }, select: { city: true } }),
    ]);

  const paidBookings = bookings.filter(
    (b) => b.status === "CONFIRMED" || b.status === "COMPLETED"
  );
  const gmv = paidBookings.reduce((s, b) => s + b.totalInr, 0);
  const commission = paidBookings.reduce((s, b) => s + b.platformFeeInr, 0);

  const cityAgg = new Map<string, { label: string; revenue: number; bookings: number }>();
  for (const v of venues) {
    if (!cityAgg.has(v.city)) {
      cityAgg.set(v.city, { label: v.city, revenue: 0, bookings: 0 });
    }
  }
  for (const b of paidBookings) {
    const city = b.venue.city;
    const item = cityAgg.get(city) ?? { label: city, revenue: 0, bookings: 0 };
    item.revenue += Math.round(b.totalInr);
    item.bookings += 1;
    cityAgg.set(city, item);
  }

  const cityChartData = Array.from(cityAgg.values());

  return (
    <PortalShell
      portalTitle="Platform Governance Console"
      badgeText="Super Admin"
      userName={user.name}
      userEmail={user.email}
      navItems={SUPER_ADMIN_NAV}
      loginHref="/super-admin/login"
    >
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Pending Approvals
              </CardTitle>
            </CardHeader>
            <CardContent className="text-3xl font-display font-bold text-amber-500">
              {pendingAdmins + pendingVenues}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Platform GMV
              </CardTitle>
            </CardHeader>
            <CardContent className="text-3xl font-display font-bold text-primary">
              {formatInr(gmv)}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Platform Commission
              </CardTitle>
            </CardHeader>
            <CardContent className="text-3xl font-display font-bold">
              {formatInr(commission)}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Users / Active Sports
              </CardTitle>
            </CardHeader>
            <CardContent className="text-3xl font-display font-bold">
              {totalUsers} / {activeSports}
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>GMV Revenue by City (INR)</CardTitle>
            </CardHeader>
            <CardContent>
              <RevenueBarChart data={cityChartData} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Confirmed Bookings by City</CardTitle>
            </CardHeader>
            <CardContent>
              <BookingsAreaChart data={cityChartData} />
            </CardContent>
          </Card>
        </div>
      </div>
    </PortalShell>
  );
}
