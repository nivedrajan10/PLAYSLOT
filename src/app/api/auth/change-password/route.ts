import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyCsrfOrigin } from "@/lib/auth/csrf";
import { getSessionUser } from "@/lib/auth/session";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { getClientIp } from "@/lib/auth/rate-limit";
import { changePasswordSchema } from "@/lib/validators/auth";
import { dispatchNotification } from "@/lib/notifications/mailer";
import { writeAuditLog } from "@/lib/audit";

export async function POST(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = changePasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid password payload" },
        { status: 400 }
      );
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: sessionUser.id },
      select: { id: true, email: true, passwordHash: true, roleName: true },
    });

    if (!dbUser) {
      return NextResponse.json({ error: "Account not found" }, { status: 404 });
    }

    if (dbUser.passwordHash) {
      if (!parsed.data.currentPassword) {
        return NextResponse.json(
          { error: "Enter your current password to continue" },
          { status: 400 }
        );
      }
      const valid = await verifyPassword(
        parsed.data.currentPassword,
        dbUser.passwordHash
      );
      if (!valid) {
        return NextResponse.json(
          { error: "Current password is incorrect" },
          { status: 401 }
        );
      }
      const sameAsOld = await verifyPassword(
        parsed.data.newPassword,
        dbUser.passwordHash
      );
      if (sameAsOld) {
        return NextResponse.json(
          { error: "New password must be different from your current password" },
          { status: 400 }
        );
      }
    }

    const newHash = await hashPassword(parsed.data.newPassword);
    await prisma.user.update({
      where: { id: dbUser.id },
      data: { passwordHash: newHash },
    });

    await writeAuditLog({
      actorId: dbUser.id,
      actorRole: dbUser.roleName,
      action: "PASSWORD_CHANGED",
      entityType: "User",
      entityId: dbUser.id,
      ipAddress: getClientIp(request),
    });

    await dispatchNotification({
      userId: dbUser.id,
      email: dbUser.email,
      type: "SECURITY",
      title: "Password Changed",
      message: "Your PlaySlot account password was updated from your profile settings.",
      link: "/profile",
      emailSubject: "PlaySlot Password Updated",
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Change password error:", err);
    return NextResponse.json(
      { error: "Could not change password" },
      { status: 500 }
    );
  }
}
