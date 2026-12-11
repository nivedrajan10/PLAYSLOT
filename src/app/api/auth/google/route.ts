import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { googleDevLoginSchema } from "@/lib/validators/auth";
import { attachSessionCookie } from "@/lib/auth/session";
import { verifyCsrfOrigin } from "@/lib/auth/csrf";
import type { UserRole } from "@/lib/auth/jwt";

/**
 * Supports real Google OAuth when GOOGLE_CLIENT_ID is set, and provides
 * a local dev Google sign-in adapter when OAuth credentials are unset.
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

  try {
    const body = await request.json();
    const parsed = googleDevLoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid Google profile payload" },
        { status: 400 }
      );
    }

    const { email, name } = parsed.data;
    let user = await prisma.user.findUnique({ where: { email } });

    if (user && user.roleName !== "USER") {
      return NextResponse.json(
        { error: "Google OAuth login is only available for Player accounts" },
        { status: 403 }
      );
    }

    if (user && user.status !== "ACTIVE") {
      return NextResponse.json(
        { error: `Account is ${user.status.toLowerCase()}` },
        { status: 403 }
      );
    }

    if (!user) {
      const userRole = await prisma.role.upsert({
        where: { name: "USER" },
        update: {},
        create: { name: "USER", description: "Player" },
      });
      user = await prisma.user.create({
        data: {
          email,
          name: name ?? email.split("@")[0],
          googleId: `dev_google_${Date.now()}`,
          roleId: userRole.id,
          roleName: "USER",
          status: "ACTIVE",
          city: "Bengaluru",
        },
      });
    }

    const response = NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.roleName,
        city: user.city,
      },
    });
    return attachSessionCookie(response, {
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.roleName as UserRole,
      status: user.status,
    });
  } catch (err) {
    console.error("Google auth error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
