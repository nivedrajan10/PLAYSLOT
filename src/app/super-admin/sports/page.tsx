"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { PortalShell } from "@/components/layout/portal-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";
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

interface SportItem {
  id: string;
  name: string;
  slug: string;
  emoji: string;
  description: string | null;
  rules: string | null;
  defaultDurationMin: number;
  isActive: boolean;
  _count: { courts: number };
}

export default function SuperAdminSportsPage() {
  const [sports, setSports] = useState<SportItem[]>([]);
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("🏅");
  const [duration, setDuration] = useState(60);
  const [description, setDescription] = useState("");
  const [rules, setRules] = useState("");
  const [saving, setSaving] = useState(false);

  async function load() {
    const res = await fetch("/api/super-admin/sports");
    if (res.ok) {
      const data = await res.json();
      setSports(data.sports ?? []);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/super-admin/sports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          emoji,
          defaultDurationMin: duration,
          description,
          rules,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to create sport");
        return;
      }
      toast.success(`Added ${name} to Sports Catalog`);
      setName("");
      setDescription("");
      setRules("");
      load();
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(sport: SportItem) {
    const res = await fetch("/api/super-admin/sports", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: sport.id, isActive: !sport.isActive }),
    });
    if (res.ok) {
      toast.success(`${sport.name} ${sport.isActive ? "disabled" : "enabled"}`);
      load();
    }
  }

  return (
    <PortalShell
      portalTitle="Dynamic Sports Catalog"
      badgeText="Super Admin"
      userName="Super Admin"
      userEmail="superadmin@playslot.in"
      navItems={NAV}
      loginHref="/super-admin/login"
    >
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1 h-fit">
          <CardHeader>
            <CardTitle>Add New Sport</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="s-name">Sport Name</Label>
                <Input
                  id="s-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Pickleball"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="s-emoji">Emoji Icon</Label>
                  <Input
                    id="s-emoji"
                    required
                    value={emoji}
                    onChange={(e) => setEmoji(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="s-dur">Default Slot</Label>
                  <select
                    id="s-dur"
                    value={duration}
                    onChange={(e) => setDuration(Number(e.target.value))}
                    className="flex h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
                  >
                    <option value={30}>30 min</option>
                    <option value={60}>60 min</option>
                    <option value={90}>90 min</option>
                  </select>
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="s-desc">Description</Label>
                <Input
                  id="s-desc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Cushioned indoor & outdoor courts"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="s-rules">Default Rules</Label>
                <Textarea
                  id="s-rules"
                  value={rules}
                  onChange={(e) => setRules(e.target.value)}
                  placeholder="Non-marking court shoes mandatory."
                />
              </div>
              <Button type="submit" className="w-full" disabled={saving}>
                <Plus className="h-4 w-4" /> {saving ? "Adding..." : "Add Sport"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Supported Sports ({sports.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {sports.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between gap-4 rounded-xl border border-border p-4"
              >
                <div className="flex items-start gap-3">
                  <span className="text-2xl">{s.emoji}</span>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-semibold">{s.name}</p>
                      <Badge variant={s.isActive ? "default" : "secondary"}>
                        {s.isActive ? "Active" : "Inactive"}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        {s.defaultDurationMin}m default &bull; {s._count.courts} courts
                      </span>
                    </div>
                    {s.description && (
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {s.description}
                      </p>
                    )}
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => toggleActive(s)}
                >
                  {s.isActive ? "Disable" : "Enable"}
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </PortalShell>
  );
}
