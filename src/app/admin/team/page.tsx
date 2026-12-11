"use client";

import { useEffect, useState } from "react";
import { Eye, EyeOff, ShieldCheck, UserPlus, UserX } from "lucide-react";
import { toast } from "sonner";
import { PortalShell } from "@/components/layout/portal-shell";
import { ADMIN_NAV } from "@/components/layout/portal-nav";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

interface AdminRow {
  id: string;
  name: string;
  email: string;
  status: string;
  createdAt: string;
  isPrimaryOwner: boolean;
  _count: { ownedVenues: number };
}

export default function AdminTeamPage() {
  const [admins, setAdmins] = useState<AdminRow[]>([]);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);

  async function load() {
    const res = await fetch("/api/admin/team");
    if (res.ok) {
      const data = await res.json();
      setAdmins(data.admins ?? []);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleGrant(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/team", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          name: name.trim() || undefined,
          password: password || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to grant admin access");
        return;
      }
      toast.success(`Admin access granted to ${data.admin.email}`);
      setEmail("");
      setName("");
      setPassword("");
      load();
    } finally {
      setSaving(false);
    }
  }

  async function handleAction(
    userId: string,
    targetEmail: string,
    action: "REVOKE" | "SUSPEND" | "ACTIVATE"
  ) {
    const res = await fetch("/api/admin/team", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, action }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error ?? "Action failed");
      return;
    }
    toast.success(
      action === "REVOKE"
        ? `Revoked admin access from ${targetEmail}`
        : `${targetEmail} updated (${action.toLowerCase()})`
    );
    load();
  }

  return (
    <PortalShell
      portalTitle="Admin Access & Team"
      badgeText="Admin"
      userName="PlaySlot Admin"
      userEmail="Admin Portal"
      navItems={ADMIN_NAV}
      loginHref="/admin/login"
    >
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1 h-fit">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserPlus className="h-5 w-5 text-primary" /> Grant Admin Access
            </CardTitle>
            <CardDescription>
              Add another email ID as an authorized PlaySlot Admin. Existing player emails are promoted automatically; new emails require an initial password.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleGrant} className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="admin-email">Email ID</Label>
                <Input
                  id="admin-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="teammate@gmail.com"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="admin-name">Name (Optional for existing user)</Label>
                <Input
                  id="admin-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Co-Admin Name"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="admin-pass">
                  Initial Password (Required for new email, min 8 chars)
                </Label>
                <div className="relative">
                  <Input
                    id="admin-pass"
                    type={showPassword ? "text" : "password"}
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Leave blank if email already signed up"
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <Button type="submit" className="w-full" disabled={saving}>
                <ShieldCheck className="h-4 w-4" />
                {saving ? "Granting Access..." : "Grant Admin Access"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Authorized Admins ({admins.length})</CardTitle>
            <CardDescription>
              Only listed accounts can access the Admin Portal and manage sports centers, courts, and bookings.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {admins.map((a) => (
              <div
                key={a.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-border p-4"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{a.name}</span>
                    {a.isPrimaryOwner ? (
                      <Badge variant="solid">Primary Owner</Badge>
                    ) : (
                      <Badge variant="outline">Co-Admin</Badge>
                    )}
                    <Badge variant={a.status === "ACTIVE" ? "default" : "warning"}>
                      {a.status}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {a.email} &bull; Added {new Date(a.createdAt).toLocaleDateString()}
                  </p>
                </div>

                {!a.isPrimaryOwner && (
                  <div className="flex flex-wrap gap-2">
                    {a.status === "ACTIVE" ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleAction(a.id, a.email, "SUSPEND")}
                      >
                        Suspend
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        onClick={() => handleAction(a.id, a.email, "ACTIVATE")}
                      >
                        Activate
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => handleAction(a.id, a.email, "REVOKE")}
                    >
                      <UserX className="h-3.5 w-3.5" /> Revoke Admin
                    </Button>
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
