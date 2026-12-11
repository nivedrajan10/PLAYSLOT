"use client";

import { useEffect, useState } from "react";
import { Check, X } from "lucide-react";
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

interface PendingAdmin {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  city: string | null;
}

interface PendingVenue {
  id: string;
  name: string;
  city: string;
  address: string;
  owner: { name: string; email: string };
}

export default function SuperAdminApprovalsPage() {
  const [admins, setAdmins] = useState<PendingAdmin[]>([]);
  const [venues, setVenues] = useState<PendingVenue[]>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    const res = await fetch("/api/super-admin/approvals");
    if (res.ok) {
      const data = await res.json();
      setAdmins(data.pendingAdmins ?? []);
      setVenues(data.pendingVenues ?? []);
    }
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  async function handleDecision(
    targetType: "USER" | "VENUE",
    targetId: string,
    decision: "APPROVE" | "REJECT"
  ) {
    const res = await fetch("/api/super-admin/approvals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetType, targetId, decision }),
    });
    if (!res.ok) {
      toast.error("Action failed");
      return;
    }
    toast.success(`${targetType === "USER" ? "Venue Admin" : "Venue"} ${decision.toLowerCase()}d`);
    load();
  }

  return (
    <PortalShell
      portalTitle="Approvals Queue"
      badgeText="Super Admin"
      userName="Super Admin"
      userEmail="superadmin@playslot.in"
      navItems={NAV}
      loginHref="/super-admin/login"
    >
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Pending Venue Admin Accounts ({admins.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {loading ? (
              <p className="text-sm text-muted-foreground">Loading queue...</p>
            ) : admins.length === 0 ? (
              <p className="text-sm text-muted-foreground">No pending venue admin applications.</p>
            ) : (
              admins.map((a) => (
                <div
                  key={a.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-border p-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-semibold">{a.name}</p>
                      <Badge variant="warning">PENDING</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {a.email} &bull; {a.phone ?? "No phone"} &bull; {a.city ?? "India"}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => handleDecision("USER", a.id, "APPROVE")}>
                      <Check className="h-4 w-4" /> Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => handleDecision("USER", a.id, "REJECT")}
                    >
                      <X className="h-4 w-4" /> Reject
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Pending Venue Listings ({venues.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {loading ? (
              <p className="text-sm text-muted-foreground">Loading queue...</p>
            ) : venues.length === 0 ? (
              <p className="text-sm text-muted-foreground">No pending venues awaiting review.</p>
            ) : (
              venues.map((v) => (
                <div
                  key={v.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-border p-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-semibold">{v.name}</p>
                      <Badge variant="warning">PENDING</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {v.city} &bull; {v.address}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Owner: {v.owner.name} ({v.owner.email})
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => handleDecision("VENUE", v.id, "APPROVE")}>
                      <Check className="h-4 w-4" /> Approve Venue
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => handleDecision("VENUE", v.id, "REJECT")}
                    >
                      <X className="h-4 w-4" /> Reject
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </PortalShell>
  );
}
