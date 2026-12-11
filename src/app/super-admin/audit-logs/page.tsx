"use client";

import { useEffect, useState } from "react";
import { PortalShell } from "@/components/layout/portal-shell";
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

interface AuditRow {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  actorRole: string | null;
  metadata: string | null;
  createdAt: string;
  actor: { name: string; email: string } | null;
}

export default function SuperAdminAuditLogsPage() {
  const [logs, setLogs] = useState<AuditRow[]>([]);

  useEffect(() => {
    fetch("/api/super-admin/audit-logs")
      .then((r) => r.json())
      .then((d) => setLogs(d.logs ?? []));
  }, []);

  return (
    <PortalShell
      portalTitle="Platform Audit Logs"
      badgeText="Super Admin"
      userName="Super Admin"
      userEmail="superadmin@playslot.in"
      navItems={NAV}
      loginHref="/super-admin/login"
    >
      <Card>
        <CardHeader>
          <CardTitle>Recent Governance &amp; Security Events</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {logs.map((log) => (
            <div
              key={log.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-border p-3 text-xs"
            >
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <Badge>{log.action}</Badge>
                  <span className="font-semibold">
                    {log.entityType}:{log.entityId.slice(0, 12)}
                  </span>
                </div>
                <p className="text-muted-foreground">
                  Actor: {log.actor ? `${log.actor.name} (${log.actorRole})` : "System"}
                  {log.metadata ? ` • ${log.metadata}` : ""}
                </p>
              </div>
              <span className="text-muted-foreground shrink-0">
                {new Date(log.createdAt).toLocaleString()}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>
    </PortalShell>
  );
}
