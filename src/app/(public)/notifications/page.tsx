"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck, Mail } from "lucide-react";
import { toast } from "sonner";
import { PublicShell, type ShellUser } from "@/components/layout/public-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface NotifRow {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string | null;
  isRead: boolean;
  createdAt: string;
}

interface EmailRow {
  id: string;
  subject: string;
  provider: string;
  createdAt: string;
}

export default function NotificationsPage() {
  const [user, setUser] = useState<ShellUser | null>(null);
  const [notifications, setNotifications] = useState<NotifRow[]>([]);
  const [emails, setEmails] = useState<EmailRow[]>([]);

  async function load() {
    const [mRes, nRes] = await Promise.all([
      fetch("/api/auth/me"),
      fetch("/api/notifications"),
    ]);
    if (mRes.ok) {
      const m = await mRes.json();
      setUser(m.user ?? null);
    }
    if (nRes.ok) {
      const d = await nRes.json();
      setNotifications(d.notifications ?? []);
      setEmails(d.emailLogs ?? []);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function markAllRead() {
    await fetch("/api/notifications", { method: "POST" });
    toast.success("All notifications marked as read");
    load();
  }

  return (
    <PublicShell user={user}>
      <div className="mx-auto max-w-4xl px-4 sm:px-6 py-6 space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold flex items-center gap-2">
            <Bell className="h-6 w-6 text-primary" /> Alerts &amp; Reminders
          </h1>
          <Button variant="outline" size="sm" onClick={markAllRead}>
            <CheckCheck className="h-4 w-4" /> Mark All Read
          </Button>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>In-App Notifications</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {notifications.length === 0 ? (
              <p className="text-sm text-muted-foreground">You are all caught up!</p>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className={`rounded-xl border p-3.5 space-y-1 ${
                    n.isRead ? "border-border opacity-75" : "border-primary/40 bg-primary/5"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge variant={n.type === "REMINDER_1H" ? "warning" : "default"}>
                        {n.type}
                      </Badge>
                      <span className="font-semibold text-sm">{n.title}</span>
                    </div>
                    <span className="text-[11px] text-muted-foreground">
                      {new Date(n.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">{n.message}</p>
                  {n.link && (
                    <Link href={n.link} className="text-xs font-semibold text-primary hover:underline">
                      Open &rarr;
                    </Link>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Mail className="h-4 w-4 text-primary" /> Dispatched Email Log
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {emails.length === 0 ? (
              <p className="text-xs text-muted-foreground">No emails dispatched yet.</p>
            ) : (
              emails.map((e) => (
                <div key={e.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs">
                  <span className="font-medium">{e.subject}</span>
                  <span className="text-muted-foreground">
                    {e.provider} &bull; {new Date(e.createdAt).toLocaleString()}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </PublicShell>
  );
}
