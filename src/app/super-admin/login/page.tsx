"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ShieldCheck, Zap } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { ThemeToggle } from "@/components/layout/theme-toggle";

export default function SuperAdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          portal: "SUPER_ADMIN",
          rememberMe,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Login failed");
        return;
      }
      toast.success("Signed in to PlaySlot Governance Console");
      router.push("/super-admin/dashboard");
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-gradient-to-br from-background via-background to-amber-500/10">
      <div className="absolute top-4 right-4">
        <ThemeToggle />
      </div>

      <Link href="/" className="mb-6 flex items-center gap-2 font-display text-2xl font-extrabold">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <Zap className="h-5 w-5 fill-current" />
        </span>
        Play<span className="text-primary">Slot</span>
        <span className="text-xs font-semibold rounded-full bg-amber-500/15 text-amber-500 px-2.5 py-0.5">
          Platform Owner
        </span>
      </Link>

      <Card className="w-full max-w-md border-amber-500/30">
        <CardHeader>
          <div className="flex items-center gap-2 text-amber-500 text-xs font-semibold uppercase tracking-wider mb-1">
            <ShieldCheck className="h-4 w-4" /> Super Admin Console
          </div>
          <CardTitle className="text-2xl">Platform Governance Login</CardTitle>
          <CardDescription>
            Restricted to PlaySlot platform administrators.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="email">Admin Email</Label>
              <Input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="superadmin@playslot.in"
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
            <label
              htmlFor="super-admin-remember-me"
              className="flex cursor-pointer items-center gap-2 pt-0.5 text-sm text-foreground select-none"
            >
              <input
                id="super-admin-remember-me"
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="h-4 w-4 rounded border-border accent-primary cursor-pointer"
              />
              <span>Remember me for 30 days</span>
            </label>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Verifying..." : "Enter Governance Console"}
            </Button>
          </form>

          <p className="text-center text-xs text-muted-foreground pt-1">
            <Link href="/" className="hover:text-foreground">
              Return to PlaySlot Home
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
