"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { PortalShell } from "@/components/layout/portal-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const NAV = [
  { href: "/super-admin/dashboard", label: "Overview & Analytics", icon: "dashboard" as const },
  { href: "/super-admin/approvals", label: "Approvals Queue", icon: "approvals" as const },
  { href: "/super-admin/sports", label: "Sports Catalog", icon: "sports" as const },
  { href: "/super-admin/users", label: "Users & Roles", icon: "users" as const },
  { href: "/super-admin/venues", label: "All Venues", icon: "venues" as const },
  { href: "/super-admin/disputes", label: "Disputes & Refunds", icon: "disputes" as const },
  { href: "/super-admin/settings", label: "Commission & Rules", icon: "settings" as const },
  { href: "/super-admin/audit-logs", label: "Audit Logs", icon: "audit" as const },
];

interface VenueRow {
  id: string;
  name: string;
  city: string;
  status: string;
  ratingAvg: number;
  owner: { name: string; email: string };
  _count: { courts: number; bookings: number };
}

export default function SuperAdminVenuesPage() {
  const [venues, setVenues] = useState<VenueRow[]>([]);

  async function load() {
    const res = await fetch("/api/super-admin/venues");
    if (res.ok) {
      const data = await res.json();
      setVenues(data.venues ?? []);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function updateStatus(id: string, status: string) {
    const res = await fetch("/api/super-admin/venues", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    if (res.ok) {
      toast.success(`Venue marked ${status}`);
      load();
    }
  }

  return (
    <PortalShell
      portalTitle="All Platform Venues"
      badgeText="Super Admin"
      userName="Super Admin"
      userEmail="superadmin@playslot.in"
      navItems={NAV}
      loginHref="/super-admin/login"
    >
      <Card>
        <CardHeader>
          <CardTitle>Venues ({venues.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {venues.map((v) => (
            <div
              key={v.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-border p-4"
            >
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-semibold">{v.name}</p>
                  <Badge
                    variant={
                      v.status === "APPROVED"
                        ? "default"
                        : v.status === "SUSPENDED"
                        ? "destructive"
                        : "warning"
                    }
                  >
                    {v.status}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {v.city} &bull; Owner: {v.owner.name} &bull; {v._count.courts} courts &bull;{" "}
                  {v._count.bookings} bookings
                </p>
              </div>
              <div className="flex gap-2">
                {v.status !== "APPROVED" && (
                  <Button size="sm" onClick={() => updateStatus(v.id, "APPROVED")}>
                    Approve
                  </Button>
                )}
                {v.status === "APPROVED" && (
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => updateStatus(v.id, "SUSPENDED")}
                  >
                    Suspend
                  </Button>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </PortalShell>
  );
}
