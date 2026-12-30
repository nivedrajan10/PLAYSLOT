"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { ThemeToggle } from "@/components/layout/theme-toggle";

type Step = "email" | "verify" | "reset" | "done";

function ForgotPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isAdminPortal = searchParams.get("portal") === "VENUE_ADMIN";
  const backHref = isAdminPortal ? "/admin/login" : "/login";

  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [inlineError, setInlineError] = useState<string | null>(null);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = setTimeout(() => setResendCooldown((v) => Math.max(0, v - 1)), 1000);
    return () => clearTimeout(id);
  }, [resendCooldown]);

  async function requestCode(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setInlineError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error ?? "Could not send verification code";
        setInlineError(msg);
        toast.error(msg);
        return;
      }
      toast.success("Check your email for the 6-digit verification code.");
      setResendCooldown(45);
      setStep("verify");
    } finally {
      setLoading(false);
    }
  }

  async function verifyCode(e: React.FormEvent) {
    e.preventDefault();
    setInlineError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          code: code.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error ?? "Invalid verification code";
        setInlineError(msg);
        toast.error(msg);
        return;
      }
      setResetToken(data.resetToken);
      toast.success("Email verified! Choose your new password.");
      setStep("reset");
    } finally {
      setLoading(false);
    }
  }

  async function submitNewPassword(e: React.FormEvent) {
    e.preventDefault();
    setInlineError(null);
    if (newPassword !== confirmPassword) {
      const msg = "Passwords do not match";
      setInlineError(msg);
      toast.error(msg);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resetToken,
          newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error ?? "Could not update password";
        setInlineError(msg);
        toast.error(msg);
        return;
      }
      toast.success("Password updated! Sign in with your new password.");
      setStep("done");
      setTimeout(() => {
        router.push(data.redirectTo || backHref);
      }, 1200);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-gradient-to-br from-background via-background to-primary/10">
      <div className="absolute top-4 right-4">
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
          <div className="mb-2 flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <span className={step === "email" ? "text-primary font-semibold" : ""}>
              1. Email
            </span>
            <span>/</span>
            <span className={step === "verify" ? "text-primary font-semibold" : ""}>
              2. Verify Code
            </span>
            <span>/</span>
            <span className={step === "reset" || step === "done" ? "text-primary font-semibold" : ""}>
              3. New Password
            </span>
          </div>
          <CardTitle className="text-2xl">Reset Forgot Password</CardTitle>
          <CardDescription>
            {step === "email" &&
              "Enter your registered email address and we will send you a 6-digit verification code."}
            {step === "verify" &&
              `Enter the 6-digit verification code sent to ${email}.`}
            {step === "reset" && "Create a strong new password for your account."}
            {step === "done" && "Your password has been changed successfully."}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {inlineError && (
            <div
              role="alert"
              className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {inlineError}
            </div>
          )}

          {step === "email" && (
            <form onSubmit={requestCode} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="reset-email">Registered Email Address</Label>
                <Input
                  id="reset-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </div>
              <Button type="submit" className="w-full" size="lg" disabled={loading}>
                <Mail className="h-4 w-4" />
                {loading ? "Sending code..." : "Send Verification Code"}
              </Button>
            </form>
          )}

          {step === "verify" && (
            <form onSubmit={verifyCode} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="otp-code">6-Digit Verification Code</Label>
                <Input
                  id="otp-code"
                  type="text"
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  required
                  autoComplete="one-time-code"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="123456"
                  className="text-center text-lg font-bold tracking-[0.4em]"
                />
              </div>
              <Button
                type="submit"
                className="w-full"
                size="lg"
                disabled={loading || code.length !== 6}
              >
                <ShieldCheck className="h-4 w-4" />
                {loading ? "Verifying..." : "Verify Code"}
              </Button>
              <div className="flex items-center justify-between text-xs text-muted-foreground pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setCode("");
                    setInlineError(null);
                    setStep("email");
                  }}
                  className="hover:text-foreground underline"
                >
                  Change email
                </button>
                <button
                  type="button"
                  disabled={loading || resendCooldown > 0}
                  onClick={() => requestCode()}
                  className="font-medium text-primary hover:underline disabled:opacity-50"
                >
                  {resendCooldown > 0
                    ? `Resend in ${resendCooldown}s`
                    : "Resend code"}
                </button>
              </div>
            </form>
          )}

          {step === "reset" && (
            <form onSubmit={submitNewPassword} className="space-y-3.5">
              <div className="rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-xs text-primary flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Verified: {email}</span>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-password">New Password (min 8 characters)</Label>
                <div className="relative">
                  <Input
                    id="new-password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new password"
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
              <div className="space-y-1.5">
                <Label htmlFor="confirm-new-password">Confirm New Password</Label>
                <Input
                  id="confirm-new-password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                />
              </div>
              <Button type="submit" className="w-full" size="lg" disabled={loading}>
                <KeyRound className="h-4 w-4" />
                {loading ? "Updating password..." : "Change Password"}
              </Button>
            </form>
          )}

          {step === "done" && (
            <div className="space-y-3 py-2 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-primary" />
              <p className="text-sm text-muted-foreground">
                Redirecting you to sign in with your new password...
              </p>
              <Button asChild className="w-full">
                <Link href={backHref}>Go to Sign In</Link>
              </Button>
            </div>
          )}

          <div className="border-t border-border pt-4 text-center text-xs text-muted-foreground">
            <Link
              href={backHref}
              className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Sign In
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <ForgotPasswordForm />
    </Suspense>
  );
}
