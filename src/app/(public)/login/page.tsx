"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Mail, Phone, ShieldCheck, Smartphone, Zap } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { ThemeToggle } from "@/components/layout/theme-toggle";

function PlayerLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextUrl = searchParams.get("next") || "/";

  const [tab, setTab] = useState<"email" | "otp">("email");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleEmailLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, portal: "USER" }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Login failed");
        return;
      }
      toast.success(`Welcome back, ${data.user.name}!`);
      router.push(nextUrl);
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  async function handleRequestOtp() {
    setLoading(true);
    try {
      const res = await fetch("/api/auth/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to send OTP");
        return;
      }
      setOtpSent(true);
      if (data.devOtp) {
        setDevOtpHint(data.devOtp);
        toast.info(`Dev OTP code: ${data.devOtp}`);
      } else {
        toast.success("OTP sent to your mobile");
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch("/api/auth/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, code: otpCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "OTP verification failed");
        return;
      }
      toast.success(`Signed in as ${data.user.name}`);
      router.push(nextUrl);
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleSignIn() {
    setLoading(true);
    try {
      const res = await fetch("/api/auth/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "arjun@playslot.in",
          name: "Arjun Sharma",
        }),
      });
      const data = await res.json();
      if (data.redirectUrl) {
        window.location.href = data.redirectUrl;
        return;
      }
      if (!res.ok) {
        toast.error(data.error ?? "Google sign-in failed");
        return;
      }
      toast.success(`Signed in with Google as ${data.user.name}`);
      router.push(nextUrl);
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-gradient-to-br from-background via-background to-primary/10">
      <div className="absolute top-4 right-4 flex items-center gap-2">
        <ThemeToggle />
      </div>

      <Link href="/" className="mb-6 flex items-center gap-2 font-display text-2xl font-extrabold">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <Zap className="h-5 w-5 fill-current" />
        </span>
        Play<span className="text-primary">Slot</span>
      </Link>

      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-2xl">Player Sign In</CardTitle>
          <CardDescription>
            Book turfs, courts &amp; swimming lanes in seconds.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 rounded-xl bg-muted p-1">
            <button
              type="button"
              onClick={() => setTab("email")}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all ${
                tab === "email" ? "bg-background shadow-sm text-foreground" : "text-muted-foreground"
              }`}
            >
              <Mail className="h-3.5 w-3.5" /> Email &amp; Password
            </button>
            <button
              type="button"
              onClick={() => setTab("otp")}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all ${
                tab === "otp" ? "bg-background shadow-sm text-foreground" : "text-muted-foreground"
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" /> Phone OTP
            </button>
          </div>

          {tab === "email" ? (
            <form onSubmit={handleEmailLogin} className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="arjun@playslot.in"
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
                {loading ? "Signing in..." : "Sign In"}
              </Button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="phone">Mobile Number</Label>
                <div className="flex gap-2">
                  <Input
                    id="phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+919811111101"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleRequestOtp}
                    disabled={loading || !phone}
                  >
                    <Phone className="h-4 w-4" />
                    {otpSent ? "Resend" : "Send OTP"}
                  </Button>
                </div>
              </div>
              {otpSent && (
                <div className="space-y-1.5">
                  <Label htmlFor="otp">6-Digit OTP</Label>
                  <Input
                    id="otp"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="123456"
                    maxLength={6}
                    required
                  />
                  {devOtpHint && (
                    <p className="text-xs text-primary font-medium">
                      Local Dev OTP: {devOtpHint}
                    </p>
                  )}
                  <Button type="submit" className="w-full" disabled={loading}>
                    Verify &amp; Sign In
                  </Button>
                </div>
              )}
            </form>
          )}

          <div className="relative py-1">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-border" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-card px-2 text-muted-foreground">or</span>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={handleGoogleSignIn}
            disabled={loading}
          >
            Continue with Google
          </Button>

          <div className="rounded-xl bg-muted/60 p-3 text-xs space-y-1.5">
            <p className="font-semibold text-foreground">Demo Player Account:</p>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">arjun@playslot.in / Player@123</span>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => {
                  setTab("email");
                  setEmail("arjun@playslot.in");
                  setPassword("Player@123");
                }}
              >
                Fill
              </Button>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-muted-foreground pt-2">
            <span>
              New player?{" "}
              <Link href="/signup" className="font-semibold text-primary hover:underline">
                Create account
              </Link>
            </span>
            <Link href="/admin/login" className="inline-flex items-center gap-1 hover:text-foreground">
              <ShieldCheck className="h-3.5 w-3.5" /> Venue Login
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <PlayerLoginForm />
    </Suspense>
  );
}
