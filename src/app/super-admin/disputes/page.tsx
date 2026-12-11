"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { PortalShell } from "@/components/layout/portal-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { formatInr } from "@/lib/utils";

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

interface DisputeItem {
  id: string;
  reason: string;
  description: string;
  status: string;
  resolutionNotes: string | null;
  reporter: { name: string; email: string };
  booking: {
    bookingCode: string;
    totalInr: number;
    venue: { name: string };
  };
}

export default function SuperAdminDisputesPage() {
  const [disputes, setDisputes] = useState<DisputeItem[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});

  async function load() {
    const res = await fetch("/api/super-admin/disputes");
    if (res.ok) {
      const data = await res.json();
      setDisputes(data.disputes ?? []);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function resolve(
    d: DisputeItem,
    status: "RESOLVED_REFUND" | "DISMISSED"
  ) {
    const res = await fetch("/api/super-admin/disputes", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: d.id,
        status,
        resolutionNotes: notes[d.id] || `Marked ${status} by Super Admin`,
        refundAmountInr: status === "RESOLVED_REFUND" ? d.booking.totalInr : 0,
      }),
    });
    if (!res.ok) {
      toast.error("Failed to update dispute");
      return;
    }
    toast.success(`Dispute ${status}`);
    load();
  }

  return (
    <PortalShell
      portalTitle="Disputes & Refund Escalations"
      badgeText="Super Admin"
      userName="Super Admin"
      userEmail="superadmin@playslot.in"
      navItems={NAV}
      loginHref="/super-admin/login"
    >
      <Card>
        <CardHeader>
          <CardTitle>Booking Disputes ({disputes.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {disputes.map((d) => (
            <div key={d.id} className="rounded-xl border border-border p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold">
                    {d.booking.bookingCode} &bull; {d.booking.venue.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Reporter: {d.reporter.name} ({d.reporter.email}) &bull; Booking Value:{" "}
                    {formatInr(d.booking.totalInr)}
                  </p>
                </div>
                <Badge variant={d.status === "OPEN" ? "warning" : "default"}>
                  {d.status}
                </Badge>
              </div>
              <p className="text-sm font-medium">{d.reason}</p>
              <p className="text-xs text-muted-foreground">{d.description}</p>
              {d.status === "OPEN" || d.status === "IN_REVIEW" ? (
                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <Input
                    placeholder="Resolution note..."
                    value={notes[d.id] ?? ""}
                    onChange={(e) => setNotes({ ...notes, [d.id]: e.target.value })}
                  />
                  <Button size="sm" onClick={() => resolve(d, "RESOLVED_REFUND")}>
                    Refund &amp; Resolve
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => resolve(d, "DISMISSED")}
                  >
                    Dismiss
                  </Button>
                </div>
              ) : (
                <p className="text-xs text-primary">
                  Resolution: {d.resolutionNotes}
                </p>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
    </PortalShell>
  );
}
