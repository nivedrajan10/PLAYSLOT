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
    const parsed = signupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid signup input" },
        { status: 400 }
      );
    }

    const { name, email, phone, city, password, portal } = parsed.data;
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
        description: portal === "VENUE_ADMIN" ? "Venue Owner/Manager" : "Player",
      },
    });

    const status = portal === "VENUE_ADMIN" ? "PENDING_APPROVAL" : "ACTIVE";
    const passwordHash = await hashPassword(password);

    const user = await prisma.user.create({
      data: {
        name,
        email,
        phone: cleanPhone,
        city: city ?? "Bengaluru",
        passwordHash,
        roleId: role.id,
        roleName: portal,
        status,
      },
    });

    // Notify Super Admins when a new Venue Admin requests approval
    if (portal === "VENUE_ADMIN") {
      const superAdmins = await prisma.user.findMany({
        where: { roleName: "SUPER_ADMIN", status: "ACTIVE" },
        select: { id: true },
      });
      if (superAdmins.length > 0) {
        await prisma.notification.createMany({
          data: superAdmins.map((sa) => ({
            userId: sa.id,
            type: "APPROVAL",
            title: "New Venue Admin Signup",
            message: `${name} (${email}) applied for Venue Admin access.`,
            link: "/super-admin/approvals",
          })),
        });
      }
    }

    await writeAuditLog({
      actorId: user.id,
      actorRole: portal,
      action: "USER_SIGNUP",
      entityType: "User",
      entityId: user.id,
      metadata: { portal, status },
      ipAddress: ip,
    });

    if (status === "PENDING_APPROVAL") {
      return NextResponse.json(
        {
          pendingApproval: true,
          message:
            "Account created! A Super Admin must approve your Venue Admin application before you can sign in.",
        },
        { status: 201 }
      );
    }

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

    return attachSessionCookie(response, {
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.roleName as UserRole,
      status: user.status,
    });
  } catch (err) {
    console.error("Signup error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
