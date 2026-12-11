import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { loginSchema } from "@/lib/validators/auth";
import { verifyPassword } from "@/lib/auth/password";
import { attachSessionCookie } from "@/lib/auth/session";
import { checkRateLimit, getClientIp } from "@/lib/auth/rate-limit";
import { verifyCsrfOrigin } from "@/lib/auth/csrf";
import { writeAuditLog } from "@/lib/audit";
import type { UserRole } from "@/lib/auth/jwt";

export async function POST(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const ip = getClientIp(request);
  const rl = checkRateLimit(`login:${ip}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many login attempts. Retry in ${rl.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  try {
    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid credentials payload" },
        { status: 400 }
      );
    }

    const { email, password, portal } = parsed.data;
    const user = await prisma.user.findUnique({ where: { email } });

    if (!user || !user.passwordHash) {
      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 401 }
      );
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 401 }
      );
    }

    const configuredAdminEmail = process.env.ADMIN_EMAIL?.toLowerCase().trim();

    // Enforce single authorized Admin email when configured
    if (
      user.roleName === "VENUE_ADMIN" &&
      configuredAdminEmail &&
      user.email !== configuredAdminEmail
    ) {
      return NextResponse.json(
        { error: "Access restricted to the sole authorized owner email." },
        { status: 403 }
      );
    }

    // Strict portal isolation:
    // - Regular users cannot sign in via /admin/login or /super-admin/login
    // - Super Admin must use /super-admin/login
    // - Sole Owner Admin (VENUE_ADMIN) can sign in via /admin/login OR the main /login page
    const isOwnerSigningInFromMain =
      portal === "USER" && user.roleName === "VENUE_ADMIN";

    if (user.roleName !== portal && !isOwnerSigningInFromMain) {
      return NextResponse.json(
        {
          error: `This account belongs to ${user.roleName.replace("_", " ")} and cannot sign in via the ${portal.replace("_", " ")} portal.`,
        },
        { status: 403 }
      );
    }

    if (user.status === "PENDING_APPROVAL") {
      return NextResponse.json(
        {
          error:
            "Your Venue Admin account is awaiting Super Admin approval. You will be notified once approved.",
        },
        { status: 403 }
      );
    }

    if (user.status !== "ACTIVE") {
      return NextResponse.json(
        { error: `Account is currently ${user.status.toLowerCase()}. Contact support.` },
        { status: 403 }
      );
    }

    await writeAuditLog({
      actorId: user.id,
      actorRole: user.roleName,
      action: "USER_LOGIN",
      entityType: "User",
      entityId: user.id,
      metadata: { portal },
      ipAddress: ip,
    });

    const redirectTo =
      user.roleName === "VENUE_ADMIN"
        ? "/admin/dashboard"
        : user.roleName === "SUPER_ADMIN"
        ? "/super-admin/dashboard"
        : "/";

    const response = NextResponse.json({
      redirectTo,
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
    console.error("Login error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
