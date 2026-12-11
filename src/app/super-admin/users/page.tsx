"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { PortalShell } from "@/components/layout/portal-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";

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

interface UserRow {
  id: string;
  name: string;
  email: string;
  roleName: string;
  status: string;
  city: string | null;
  _count: { bookings: number; ownedVenues: number };
}

export default function SuperAdminUsersPage() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [q, setQ] = useState("");

  async function load(query = q) {
    const res = await fetch(`/api/super-admin/users?q=${encodeURIComponent(query)}`);
    if (res.ok) {
      const data = await res.json();
      setUsers(data.users ?? []);
    }
  }

  useEffect(() => {
    load("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function setStatus(id: string, status: string) {
    const res = await fetch("/api/super-admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error ?? "Update failed");
      return;
    }
    toast.success(`User updated to ${status}`);
    load();
  }

  return (
    <PortalShell
      portalTitle="Users & Account Moderation"
      badgeText="Super Admin"
      userName="Super Admin"
      userEmail="superadmin@playslot.in"
      navItems={NAV}
      loginHref="/super-admin/login"
    >
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <CardTitle>Platform Users ({users.length})</CardTitle>
          <div className="flex gap-2">
            <Input
              placeholder="Search name, email, city..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="w-60"
            />
            <Button variant="outline" onClick={() => load(q)}>
              Search
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {users.map((u) => (
            <div
              key={u.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-border p-4"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold">{u.name}</p>
                  <Badge variant="outline">{u.roleName}</Badge>
                  <Badge
                    variant={
                      u.status === "ACTIVE"
                        ? "default"
                        : u.status === "BANNED"
                        ? "destructive"
                        : "warning"
                    }
                  >
                    {u.status}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {u.email} &bull; {u.city ?? "India"} &bull; {u._count.bookings} bookings &bull; {u._count.ownedVenues} venues
                </p>
              </div>
              {u.roleName !== "SUPER_ADMIN" && (
                <div className="flex gap-2">
                  {u.status !== "ACTIVE" && (
                    <Button size="sm" onClick={() => setStatus(u.id, "ACTIVE")}>
                      Activate
                    </Button>
                  )}
                  {u.status === "ACTIVE" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setStatus(u.id, "SUSPENDED")}
                    >
                      Suspend
                    </Button>
                  )}
                  {u.status !== "BANNED" && (
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => setStatus(u.id, "BANNED")}
                    >
                      Ban
                    </Button>
                  )}
                </div>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
    </PortalShell>
  );
}
