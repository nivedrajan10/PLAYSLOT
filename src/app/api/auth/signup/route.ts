import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { signupSchema } from "@/lib/validators/auth";
import { hashPassword } from "@/lib/auth/password";
import { attachSessionCookie } from "@/lib/auth/session";
import { checkRateLimit, getClientIp } from "@/lib/auth/rate-limit";
import { verifyCsrfOrigin } from "@/lib/auth/csrf";
import { writeAuditLog } from "@/lib/audit";
import type { UserRole } from "@/lib/auth/jwt";

export async function POST(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const ip = getClientIp(request);
  const rl = checkRateLimit(`signup:${ip}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many signup requests. Retry in ${rl.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  try {
    const body = await request.json();
    if (body?.portal && body.portal !== "USER") {
      return NextResponse.json(
        { error: "Admin signup is disabled. Only the authorized Admin can sign in." },
        { status: 403 }
      );
    }
    const parsed = signupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid signup input" },
        { status: 400 }
      );
    }

    const { name, email, phone, city, password, portal, rememberMe } = parsed.data;
    const configuredAdminEmail = process.env.ADMIN_EMAIL?.toLowerCase().trim();
    const configuredSuperEmail = process.env.SUPER_ADMIN_EMAIL?.toLowerCase().trim();
    if (
      (configuredAdminEmail && email === configuredAdminEmail) ||
      (configuredSuperEmail && email === configuredSuperEmail)
    ) {
      return NextResponse.json(
        { error: "This email is reserved and cannot be used for player signup" },
        { status: 403 }
      );
    }
    const cleanPhone = phone && phone.trim().length > 0 ? phone.trim() : null;

    const existing = await prisma.user.findFirst({
      where: cleanPhone
        ? { OR: [{ email }, { phone: cleanPhone }] }
        : { email },
    });
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email or phone already exists" },
        { status: 409 }
      );
    }

    const role = await prisma.role.upsert({
      where: { name: portal },
      update: {},
      create: {
        name: portal,
        description: "Player",
      },
    });

    const status = "ACTIVE";
    const passwordHash = await hashPassword(password);

    const user = await prisma.user.create({
      data: {
        name,
        email,
        phone: cleanPhone,
        city: city ?? "",
        passwordHash,
        roleId: role.id,
        roleName: portal,
        status,
      },
    });

    await writeAuditLog({
      actorId: user.id,
      actorRole: portal,
      action: "USER_SIGNUP",
      entityType: "User",
      entityId: user.id,
      metadata: { portal, status },
      ipAddress: ip,
    });

    const response = NextResponse.json(
      {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.roleName,
          city: user.city,
        },
      },
      { status: 201 }
    );

    return attachSessionCookie(
      response,
      {
        sub: user.id,
        email: user.email,
        name: user.name,
        role: user.roleName as UserRole,
        status: user.status,
      },
      { rememberMe }
    );
  } catch (err) {
    console.error("Signup error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
