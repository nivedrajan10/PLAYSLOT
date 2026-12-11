import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/jwt";

const USER_PROTECTED_PREFIXES = [
  "/bookings",
  "/favorites",
  "/notifications",
  "/book",
  "/profile",
];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Skip static assets and Next internals
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/icons") ||
    pathname.startsWith("/uploads") ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/sw.js" ||
    pathname === "/favicon.ico"
  ) {
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = token ? await verifySessionToken(token) : null;

  // 1. Super Admin Portal Isolation
  if (pathname.startsWith("/super-admin")) {
    if (pathname === "/super-admin/login") {
      if (session?.role === "SUPER_ADMIN") {
        return NextResponse.redirect(new URL("/super-admin/dashboard", request.url));
      }
      return NextResponse.next();
    }
    if (!session) {
      return NextResponse.redirect(new URL("/super-admin/login", request.url));
    }
    if (session.role !== "SUPER_ADMIN") {
      return NextResponse.redirect(
        new URL("/forbidden?required=SUPER_ADMIN", request.url)
      );
    }
    return NextResponse.next();
  }

  // 2. Venue Admin Portal Isolation
  if (pathname.startsWith("/admin")) {
    if (pathname === "/admin/login" || pathname === "/admin/signup") {
      if (session?.role === "VENUE_ADMIN") {
        return NextResponse.redirect(new URL("/admin/dashboard", request.url));
      }
      return NextResponse.next();
    }
    if (!session) {
      return NextResponse.redirect(new URL("/admin/login", request.url));
    }
    if (session.role !== "VENUE_ADMIN") {
      return NextResponse.redirect(
        new URL("/forbidden?required=VENUE_ADMIN", request.url)
      );
    }
    return NextResponse.next();
  }

  // 3. API Route Defense-in-Depth
  if (pathname.startsWith("/api/super-admin")) {
    if (!session) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (session.role !== "SUPER_ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/admin")) {
    if (!session) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (session.role !== "VENUE_ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    return NextResponse.next();
  }

  // 4. Redirect already-signed-in users visiting /login
  if (pathname === "/login" && session) {
    if (session.role === "VENUE_ADMIN") {
      return NextResponse.redirect(new URL("/admin/dashboard", request.url));
    }
    if (session.role === "USER") {
      return NextResponse.redirect(new URL("/", request.url));
    }
  }

  // 5. User Protected Pages
  if (USER_PROTECTED_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    if (!session) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(loginUrl);
    }
    if (session.role !== "USER") {
      return NextResponse.redirect(new URL("/forbidden?required=USER", request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
