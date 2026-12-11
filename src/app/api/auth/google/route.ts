import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { verifyCsrfOrigin } from "@/lib/auth/csrf";
import {
  GOOGLE_OAUTH_COOKIE_NAME,
  GOOGLE_OAUTH_MAX_AGE_SEC,
  signGoogleOAuthState,
} from "@/lib/auth/jwt";
import {
  getGoogleOAuthConfig,
  getRequestOrigin,
  parseRememberMeParam,
  sanitizeNextPath,
} from "@/lib/auth/oauth";

async function buildGoogleAuthorization(params: {
  origin: string;
  rememberMe: boolean;
  next: string;
  portal: "USER" | "VENUE_ADMIN";
}) {
  const config = getGoogleOAuthConfig();
  if (!config) return null;

  const state = crypto.randomUUID();
  const stateToken = await signGoogleOAuthState({
    state,
    rememberMe: params.rememberMe,
    next: params.next,
    portal: params.portal,
  });

  const redirectUri = `${params.origin}/api/auth/google/callback`;
  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", config.clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("prompt", "select_account");

  return { authUrl: authUrl.toString(), stateToken };
}

function attachOAuthStateCookie(response: NextResponse, stateToken: string) {
  response.cookies.set(GOOGLE_OAUTH_COOKIE_NAME, stateToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: GOOGLE_OAUTH_MAX_AGE_SEC,
  });
  return response;
}

/**
 * Initiates Google OAuth 2.0 Authorization Code flow via browser redirect.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = getRequestOrigin(request);
  const portal =
    url.searchParams.get("portal") === "VENUE_ADMIN" ? "VENUE_ADMIN" : "USER";
  const rememberMe = parseRememberMeParam(url.searchParams.get("rememberMe"));
  const next = sanitizeNextPath(url.searchParams.get("next"));

  const auth = await buildGoogleAuthorization({
    origin,
    rememberMe,
    next,
    portal,
  });

  if (!auth) {
    const loginPath = portal === "VENUE_ADMIN" ? "/admin/login" : "/login";
    const errUrl = new URL(loginPath, origin);
    errUrl.searchParams.set("error", "google_not_configured");
    return NextResponse.redirect(errUrl);
  }

  const response = NextResponse.redirect(auth.authUrl);
  return attachOAuthStateCookie(response, auth.stateToken);
}

/**
 * JSON variant to initiate Google OAuth 2.0 Authorization Code flow.
 */
export async function POST(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  let body: { rememberMe?: boolean; next?: string; portal?: string } = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const origin = getRequestOrigin(request);
  const portal = body.portal === "VENUE_ADMIN" ? "VENUE_ADMIN" : "USER";
  const rememberMe = parseRememberMeParam(body.rememberMe);
  const next = sanitizeNextPath(body.next);

  const auth = await buildGoogleAuthorization({
    origin,
    rememberMe,
    next,
    portal,
  });

  if (!auth) {
    return NextResponse.json(
      {
        error:
          "Google Sign-In requires GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in environment variables.",
      },
      { status: 503 }
    );
  }

  const response = NextResponse.json({ redirectUrl: auth.authUrl });
  return attachOAuthStateCookie(response, auth.stateToken);
}
