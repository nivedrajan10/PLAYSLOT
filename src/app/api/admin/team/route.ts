import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { verifyCsrfOrigin } from "@/lib/auth/csrf";
import { hashPassword } from "@/lib/auth/password";
import { writeAuditLog } from "@/lib/audit";
import { dispatchNotification } from "@/lib/notifications/mailer";

const grantAdminSchema = z.object({
  email: z
    .string()
    .trim()
    .email("Enter a valid email address")
    .transform((v) => v.toLowerCase()),
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80).optional(),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .optional()
    .or(z.literal("")),
});

const patchAdminSchema = z.object({
  userId: z.string().min(1),
  action: z.enum(["REVOKE", "SUSPEND", "ACTIVATE"]),
});

function getPrimaryAdminEmail(): string {
  return (process.env.ADMIN_EMAIL || "nivedrajan6@gmail.com").toLowerCase().trim();
}

export async function GET() {
  const { error } = await requireRole(["VENUE_ADMIN"]);
  if (error) return error;

  const primaryEmail = getPrimaryAdminEmail();
  const admins = await prisma.user.findMany({
    where: { roleName: "VENUE_ADMIN" },
    select: {
      id: true,
      name: true,
      email: true,
      status: true,
      createdAt: true,
      _count: { select: { ownedVenues: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json({
    admins: admins.map((a) => ({
      ...a,
      isPrimaryOwner: a.email.toLowerCase() === primaryEmail,
    })),
  });
}

export async function POST(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const { user, error } = await requireRole(["VENUE_ADMIN"]);
  if (error) return error;

  const body = await request.json();
  const parsed = grantAdminSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 }
    );
  }

  const { email, name, password } = parsed.data;
  const adminRole = await prisma.role.upsert({
    where: { name: "VENUE_ADMIN" },
    update: {},
    create: {
      name: "VENUE_ADMIN",
      description: "Authorized Admin who manages sports centers, courts, and slots",
    },
  });

  const existing = await prisma.user.findUnique({ where: { email } });

  if (existing) {
    if (existing.roleName === "SUPER_ADMIN") {
      return NextResponse.json(
        { error: "Cannot change role of a Super Admin account" },
        { status: 403 }
      );
    }
    if (existing.roleName === "VENUE_ADMIN" && existing.status === "ACTIVE") {
      return NextResponse.json(
        { error: `${email} already has active Admin access` },
        { status: 409 }
      );
    }

    const updated = await prisma.user.update({
      where: { id: existing.id },
      data: {
        roleId: adminRole.id,
        roleName: "VENUE_ADMIN",
        status: "ACTIVE",
        ...(name ? { name } : {}),
        ...(password ? { passwordHash: await hashPassword(password) } : {}),
      },
      select: { id: true, name: true, email: true, status: true },
    });

    await dispatchNotification({
      userId: updated.id,
      email: updated.email,
      type: "APPROVAL",
      title: "Admin Access Granted",
      message: `${user.name} granted you Admin access on PlaySlot. Sign in with your email and password.`,
      link: "/admin/dashboard",
      emailSubject: "You now have PlaySlot Admin Access",
    });

    await writeAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: "ADMIN_ACCESS_GRANTED",
      entityType: "User",
      entityId: updated.id,
      metadata: { targetEmail: updated.email, promotedFromExisting: true },
    });

    return NextResponse.json({ admin: updated }, { status: 201 });
  }

  if (!password || password.length < 8) {
    return NextResponse.json(
      {
        error:
          "This email has no existing PlaySlot account yet. Provide an initial password (min 8 characters) so they can sign in.",
      },
      { status: 400 }
    );
  }

  const created = await prisma.user.create({
    data: {
      name: name || email.split("@")[0],
      email,
      passwordHash: await hashPassword(password),
      roleId: adminRole.id,
      roleName: "VENUE_ADMIN",
      status: "ACTIVE",
    },
    select: { id: true, name: true, email: true, status: true },
  });

  await dispatchNotification({
    userId: created.id,
    email: created.email,
    type: "APPROVAL",
    title: "PlaySlot Admin Account Created",
    message: `${user.name} granted you Admin access on PlaySlot. Sign in using your email and password.`,
    link: "/admin/dashboard",
    emailSubject: "Your PlaySlot Admin Access",
  });

  await writeAuditLog({
    actorId: user.id,
    actorRole: user.role,
    action: "ADMIN_ACCESS_GRANTED",
    entityType: "User",
    entityId: created.id,
    metadata: { targetEmail: created.email, promotedFromExisting: false },
  });

  return NextResponse.json({ admin: created }, { status: 201 });
}

export async function PATCH(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const { user, error } = await requireRole(["VENUE_ADMIN"]);
  if (error) return error;

  const body = await request.json();
  const parsed = patchAdminSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const target = await prisma.user.findUnique({
    where: { id: parsed.data.userId },
  });
  if (!target || target.roleName !== "VENUE_ADMIN") {
    return NextResponse.json({ error: "Admin account not found" }, { status: 404 });
  }

  const primaryEmail = getPrimaryAdminEmail();
  if (target.email.toLowerCase() === primaryEmail) {
    return NextResponse.json(
      { error: "Cannot modify or revoke the Primary Owner account" },
      { status: 403 }
    );
  }
  if (target.id === user.id) {
    return NextResponse.json(
      { error: "Cannot revoke or suspend your own active session" },
      { status: 400 }
    );
  }

  if (parsed.data.action === "REVOKE") {
    const userRole = await prisma.role.upsert({
      where: { name: "USER" },
      update: {},
      create: { name: "USER", description: "Player" },
    });
    const primaryOwner = await prisma.user.findUnique({
      where: { email: primaryEmail },
      select: { id: true },
    });

    await prisma.$transaction(async (tx) => {
      if (primaryOwner) {
        await tx.venue.updateMany({
          where: { ownerId: target.id },
          data: { ownerId: primaryOwner.id },
        });
      }
      await tx.user.update({
        where: { id: target.id },
        data: {
          roleId: userRole.id,
          roleName: "USER",
          status: "ACTIVE",
        },
      });
    });

    await writeAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: "ADMIN_ACCESS_REVOKED",
      entityType: "User",
      entityId: target.id,
      metadata: { targetEmail: target.email },
    });

    return NextResponse.json({ updated: true, action: "REVOKE" });
  }

  const nextStatus = parsed.data.action === "SUSPEND" ? "SUSPENDED" : "ACTIVE";
  await prisma.user.update({
    where: { id: target.id },
    data: { status: nextStatus },
  });

  await writeAuditLog({
    actorId: user.id,
    actorRole: user.role,
    action: `ADMIN_${nextStatus}`,
    entityType: "User",
    entityId: target.id,
    metadata: { targetEmail: target.email },
  });

  return NextResponse.json({ updated: true, status: nextStatus });
}
