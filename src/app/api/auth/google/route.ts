import { NextResponse } from "next/server";
import { verifyCsrfOrigin } from "@/lib/auth/csrf";

/**
 * Initiates real Google OAuth when GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are configured.
 * Demo/simulated OAuth login is disabled so users must authenticate properly.
 */
export async function POST(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
    const redirectUri = `${process.env.APP_URL ?? "http://localhost:3000"}/api/auth/google/callback`;
    const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    authUrl.searchParams.set("client_id", process.env.GOOGLE_CLIENT_ID);
    authUrl.searchParams.set("redirect_uri", redirectUri);
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("scope", "openid email profile");
    return NextResponse.json({ redirectUrl: authUrl.toString() });
  }

  return NextResponse.json(
    { error: "Google OAuth is not configured. Please sign in with your email and password." },
    { status: 503 }
  );
}
