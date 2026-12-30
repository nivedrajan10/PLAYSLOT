import { describe, it, expect, afterEach } from "vitest";
import { NextResponse } from "next/server";
import { decodeJwt } from "jose";
import {
  GOOGLE_OAUTH_COOKIE_NAME,
  REMEMBER_ME_MAX_AGE_SEC,
  SESSION_COOKIE_NAME,
  signGoogleOAuthState,
  signPasswordResetToken,
  signSessionToken,
  verifyGoogleOAuthState,
  verifyPasswordResetToken,
  verifySessionToken,
} from "@/lib/auth/jwt";
import { attachSessionCookie } from "@/lib/auth/session";
import { GET as googleAuthGet } from "@/app/api/auth/google/route";
import { POST as forgotPasswordPost } from "@/app/api/auth/forgot-password/route";
import {
  changePasswordSchema,
  forgotPasswordRequestSchema,
  forgotPasswordVerifySchema,
  loginSchema,
  resetPasswordSchema,
  signupSchema,
} from "@/lib/validators/auth";

describe("30-Day Remember Me Session & Cookies", () => {
  const basePayload = {
    sub: "user_30d",
    email: "player@playslot.in",
    name: "Test Player",
    role: "USER" as const,
    status: "ACTIVE",
  };

  it("issues a 30-day JWT and Max-Age=2592000 cookie when rememberMe=true", async () => {
    const token = await signSessionToken(basePayload, { rememberMe: true });
    const claims = decodeJwt(token);
    expect(claims.iat).toBeTypeOf("number");
    expect(claims.exp).toBeTypeOf("number");
    expect((claims.exp as number) - (claims.iat as number)).toBe(REMEMBER_ME_MAX_AGE_SEC);

    const verified = await verifySessionToken(token);
    expect(verified?.rememberMe).toBe(true);

    const res = NextResponse.json({ ok: true });
    await attachSessionCookie(res, basePayload, { rememberMe: true });
    const cookie = res.cookies.get(SESSION_COOKIE_NAME);
    expect(cookie?.maxAge).toBe(REMEMBER_ME_MAX_AGE_SEC);
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.sameSite).toBe("lax");
  });

  it("issues a 24h JWT and session-only cookie (no Max-Age) when rememberMe=false", async () => {
    const token = await signSessionToken(basePayload, { rememberMe: false });
    const claims = decodeJwt(token);
    expect((claims.exp as number) - (claims.iat as number)).toBe(60 * 60 * 24);

    const verified = await verifySessionToken(token);
    expect(verified?.rememberMe).toBe(false);

    const res = NextResponse.json({ ok: true });
    await attachSessionCookie(res, basePayload, { rememberMe: false });
    const cookie = res.cookies.get(SESSION_COOKIE_NAME);
    expect(cookie?.maxAge).toBeUndefined();
    expect(cookie?.httpOnly).toBe(true);
  });

  it("defaults rememberMe to true in loginSchema and signupSchema", () => {
    const parsedLogin = loginSchema.parse({
      email: "a@b.com",
      password: "password123",
      portal: "USER",
    });
    expect(parsedLogin.rememberMe).toBe(true);

    const parsedSignup = signupSchema.parse({
      name: "Player One",
      email: "a@b.com",
      password: "password123",
    });
    expect(parsedSignup.rememberMe).toBe(true);
  });
});

describe("Google OAuth Initiation & State Token", () => {
  const prevClientId = process.env.GOOGLE_CLIENT_ID;
  const prevClientSecret = process.env.GOOGLE_CLIENT_SECRET;

  afterEach(() => {
    if (prevClientId === undefined) delete process.env.GOOGLE_CLIENT_ID;
    else process.env.GOOGLE_CLIENT_ID = prevClientId;
    if (prevClientSecret === undefined) delete process.env.GOOGLE_CLIENT_SECRET;
    else process.env.GOOGLE_CLIENT_SECRET = prevClientSecret;
  });

  it("round-trips signed OAuth state with rememberMe and portal", async () => {
    const token = await signGoogleOAuthState({
      state: "csrf-state-123",
      rememberMe: true,
      next: "/bookings",
      portal: "USER",
    });
    const parsed = await verifyGoogleOAuthState(token);
    expect(parsed).toEqual({
      state: "csrf-state-123",
      rememberMe: true,
      next: "/bookings",
      portal: "USER",
    });
  });

  it("redirects with google_not_configured when Google OAuth env vars are missing", async () => {
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;

    const req = new Request(
      "https://playslot-henna.vercel.app/api/auth/google?rememberMe=1&portal=USER"
    );
    const res = await googleAuthGet(req);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "https://playslot-henna.vercel.app/login?error=google_not_configured"
    );
  });

  it("redirects to Google Accounts with state cookie and exact origin callback when configured", async () => {
    process.env.GOOGLE_CLIENT_ID = "test-client-id.apps.googleusercontent.com";
    process.env.GOOGLE_CLIENT_SECRET = "test-client-secret";

    const req = new Request(
      "https://playslot-henna.vercel.app/api/auth/google?rememberMe=1&next=%2Fbookings&portal=USER"
    );
    const res = await googleAuthGet(req);
    expect(res.status).toBe(307);

    const location = res.headers.get("location") ?? "";
    const target = new URL(location);
    expect(target.origin + target.pathname).toBe(
      "https://accounts.google.com/o/oauth2/v2/auth"
    );
    expect(target.searchParams.get("client_id")).toBe(
      "test-client-id.apps.googleusercontent.com"
    );
    expect(target.searchParams.get("redirect_uri")).toBe(
      "https://playslot-henna.vercel.app/api/auth/google/callback"
    );
    expect(target.searchParams.get("scope")).toBe("openid email profile");

    const stateCookie = res.cookies.get(GOOGLE_OAUTH_COOKIE_NAME);
    expect(stateCookie?.value).toBeTruthy();
    const decoded = await verifyGoogleOAuthState(stateCookie!.value);
    expect(decoded?.state).toBe(target.searchParams.get("state"));
    expect(decoded?.rememberMe).toBe(true);
    expect(decoded?.next).toBe("/bookings");
  });
});

describe("Forgot Password Verification & Reset Tokens", () => {
  const prevEnv = {
    NODE_ENV: process.env.NODE_ENV,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    SMTP_HOST: process.env.SMTP_HOST,
    SMTP_USER: process.env.SMTP_USER,
    SMTP_PASS: process.env.SMTP_PASS,
  };

  afterEach(() => {
    Object.assign(process.env, prevEnv);
  });

  it("issues password reset tokens that cannot be used as login session tokens", async () => {
    const resetToken = await signPasswordResetToken({
      sub: "user_1",
      otpId: "otp_1",
      email: "player@playslot.in",
    });

    const verifiedReset = await verifyPasswordResetToken(resetToken);
    expect(verifiedReset).toEqual({
      sub: "user_1",
      otpId: "otp_1",
      email: "player@playslot.in",
    });

    const asSession = await verifySessionToken(resetToken);
    expect(asSession).toBeNull();
  });

  it("validates forgot/verify/reset/change password schemas", () => {
    expect(
      forgotPasswordRequestSchema.parse({ email: "  User@Example.com " }).email
    ).toBe("user@example.com");

    expect(
      forgotPasswordVerifySchema.parse({
        email: "user@example.com",
        code: "482910",
      }).code
    ).toBe("482910");

    expect(() =>
      forgotPasswordVerifySchema.parse({
        email: "user@example.com",
        code: "12ab",
      })
    ).toThrow();

    expect(() =>
      resetPasswordSchema.parse({
        resetToken: "valid-token-value",
        newPassword: "short",
      })
    ).toThrow();

    expect(
      changePasswordSchema.parse({
        currentPassword: "oldPassword123",
        newPassword: "newPassword123",
      }).newPassword
    ).toBe("newPassword123");
  });

  it("returns 503 in production when email delivery provider is not configured", async () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    delete process.env.RESEND_API_KEY;
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASS;

    const req = new Request("https://playslot-henna.vercel.app/api/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "player@playslot.in" }),
    });

    const res = await forgotPasswordPost(req);
    expect(res.status).toBe(503);
    const data = await res.json();
    expect(data.error).toContain("Email verification is not configured");
  });
});
