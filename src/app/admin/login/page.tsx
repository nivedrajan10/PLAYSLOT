"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Building2, Zap } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { ThemeToggle } from "@/components/layout/theme-toggle";

export default function VenueAdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, portal: "VENUE_ADMIN" }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Login failed");
        return;
      }
      toast.success(`Welcome to Venue Partner Portal, ${data.user.name}`);
      router.push("/admin/dashboard");
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-gradient-to-br from-background via-background to-emerald-500/10">
      <div className="absolute top-4 right-4">
        <ThemeToggle />
      </div>

      <Link href="/" className="mb-6 flex items-center gap-2 font-display text-2xl font-extrabold">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <Zap className="h-5 w-5 fill-current" />
        </span>
        Play<span className="text-primary">Slot</span>
        <span className="text-xs font-semibold rounded-full bg-primary/15 text-primary px-2.5 py-0.5">
          Venue Partner
        </span>
      </Link>

      <Card className="w-full max-w-md">
        <CardHeader>
          <div className="flex items-center gap-2 text-primary text-xs font-semibold uppercase tracking-wider mb-1">
            <Building2 className="h-4 w-4" /> Venue Admin Portal
          </div>
          <CardTitle className="text-2xl">Venue Owner Sign In</CardTitle>
          <CardDescription>
            Manage turfs, courts, dynamic pricing, corporate accounts, and payouts.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="email">Partner Email</Label>
              <Input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin1@playslot.in"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Signing in..." : "Sign In to Venue Portal"}
            </Button>
          </form>

          <div className="rounded-xl bg-muted/60 p-3 text-xs space-y-1.5">
            <p className="font-semibold">Demo Venue Admin:</p>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">admin1@playslot.in / VenueAdmin@123</span>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => {
                  setEmail("admin1@playslot.in");
                  setPassword("VenueAdmin@123");
                }}
              >
                Fill
              </Button>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-muted-foreground pt-2">
            <span>
              New venue partner?{" "}
              <Link href="/admin/signup" className="font-semibold text-primary hover:underline">
                Apply here
              </Link>
            </span>
            <Link href="/login" className="hover:text-foreground">
              Player Login
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
