import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyCsrfOrigin } from "@/lib/auth/csrf";
import { verifyPasswordResetToken } from "@/lib/auth/jwt";
import { hashPassword } from "@/lib/auth/password";
import { checkRateLimit, getClientIp } from "@/lib/auth/rate-limit";
import { resetPasswordSchema } from "@/lib/validators/auth";
import { dispatchNotification } from "@/lib/notifications/mailer";
import { writeAuditLog } from "@/lib/audit";

export async function POST(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const ip = getClientIp(request);
  const ipRl = checkRateLimit(`reset-pwd-ip:${ip}`, 10, 60_000);
  if (!ipRl.allowed) {
    return NextResponse.json(
      { error: `Too many requests. Retry in ${ipRl.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  try {
    const body = await request.json();
    const parsed = resetPasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid password reset payload" },
        { status: 400 }
      );
    }

    const tokenPayload = await verifyPasswordResetToken(parsed.data.resetToken);
    if (!tokenPayload) {
      return NextResponse.json(
        { error: "Verification expired or invalid. Please request a new code." },
        { status: 401 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: tokenPayload.sub },
      select: { id: true, email: true, name: true, roleName: true, status: true },
    });

    if (!user || user.status !== "ACTIVE" || user.roleName === "SUPER_ADMIN") {
      return NextResponse.json(
        { error: "Account not eligible for password reset" },
        { status: 403 }
      );
    }

    const newPasswordHash = await hashPassword(parsed.data.newPassword);

    await prisma.$transaction(async (tx) => {
      const claimed = await tx.otpCode.updateMany({
        where: {
          id: tokenPayload.otpId,
          phone: `pwdreset:${user.id}`,
          consumed: false,
          expiresAt: { gt: new Date() },
        },
        data: { consumed: true },
      });

      if (claimed.count !== 1) {
        throw new Error("OTP_EXPIRED_OR_CONSUMED");
      }

      await tx.user.update({
        where: { id: user.id },
        data: { passwordHash: newPasswordHash },
      });
    });

    await writeAuditLog({
      actorId: user.id,
      actorRole: user.roleName,
      action: "PASSWORD_RESET_COMPLETED",
      entityType: "User",
      entityId: user.id,
      ipAddress: ip,
    });

    await dispatchNotification({
      userId: user.id,
      email: user.email,
      type: "SECURITY",
      title: "Password Changed",
      message: "Your PlaySlot password was successfully updated via email verification.",
      link: user.roleName === "VENUE_ADMIN" ? "/admin/login" : "/login",
      emailSubject: "PlaySlot Password Updated",
    });

    return NextResponse.json({
      success: true,
      redirectTo: user.roleName === "VENUE_ADMIN" ? "/admin/login" : "/login",
    });
  } catch (err) {
    if (err instanceof Error && err.message === "OTP_EXPIRED_OR_CONSUMED") {
      return NextResponse.json(
        { error: "Verification code has expired or already been used. Please request a new one." },
        { status: 400 }
      );
    }
    console.error("Reset password error:", err);
    return NextResponse.json(
      { error: "Could not reset password" },
      { status: 500 }
    );
  }
}
