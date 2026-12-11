import { NextResponse } from "next/server";

/**
 * Verifies same-origin for mutating API requests to prevent CSRF attacks.
 */
export function verifyCsrfOrigin(request: Request): NextResponse | null {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return null;
  }

  const origin = request.headers.get("origin");
  if (!origin) {
    // Non-browser API clients (curl, server-side, Playwright request context) omit Origin
    return null;
  }

  const host = request.headers.get("host");
  try {
    const originUrl = new URL(origin);
    if (host && originUrl.host === host) {
      return null;
    }
    const appUrl = process.env.APP_URL;
    if (appUrl && new URL(appUrl).host === originUrl.host) {
      return null;
    }
  } catch {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  return NextResponse.json({ error: "CSRF origin mismatch" }, { status: 403 });
}
