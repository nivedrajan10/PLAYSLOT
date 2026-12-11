"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { PortalShell } from "@/components/layout/portal-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";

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

export default function SuperAdminSettingsPage() {
  const [commissionPercent, setCommissionPercent] = useState(10);
  const [gstPercent, setGstPercent] = useState(18);
  const [slotLockMinutes, setSlotLockMinutes] = useState(8);
  const [supportEmail, setSupportEmail] = useState("support@playslot.in");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/super-admin/settings")
      .then((r) => r.json())
      .then((d) => {
        if (d.settings) {
          setCommissionPercent(d.settings.commissionPercent);
          setGstPercent(d.settings.gstPercent);
          setSlotLockMinutes(d.settings.slotLockMinutes);
          setSupportEmail(d.settings.supportEmail);
        }
      });
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/super-admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          commissionPercent,
          gstPercent,
          slotLockMinutes,
          supportEmail,
        }),
      });
      if (!res.ok) {
        toast.error("Failed to update settings");
        return;
      }
      toast.success("Platform commission & lock rules saved");
    } finally {
      setSaving(false);
    }
  }

  return (
    <PortalShell
      portalTitle="Platform Commission & Rules"
      badgeText="Super Admin"
      userName="Super Admin"
      userEmail="superadmin@playslot.in"
      navItems={NAV}
      loginHref="/super-admin/login"
    >
      <Card className="max-w-lg">
        <CardHeader>
          <CardTitle>Global Economic &amp; Locking Controls</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={save} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="comm">Platform Commission (%)</Label>
              <Input
                id="comm"
                type="number"
                step="0.5"
                min={0}
                max={40}
                value={commissionPercent}
                onChange={(e) => setCommissionPercent(Number(e.target.value))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="gst">GST Rate (%)</Label>
              <Input
                id="gst"
                type="number"
                step="0.5"
                min={0}
                max={28}
                value={gstPercent}
                onChange={(e) => setGstPercent(Number(e.target.value))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lock">Slot Lock Hold Duration (minutes, 5–15)</Label>
              <Input
                id="lock"
                type="number"
                min={5}
                max={15}
                value={slotLockMinutes}
                onChange={(e) => setSlotLockMinutes(Number(e.target.value))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sup">Support Email</Label>
              <Input
                id="sup"
                type="email"
                value={supportEmail}
                onChange={(e) => setSupportEmail(e.target.value)}
              />
            </div>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save Platform Settings"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </PortalShell>
  );
}
