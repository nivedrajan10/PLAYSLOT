import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyCsrfOrigin } from "@/lib/auth/csrf";
import { signPasswordResetToken } from "@/lib/auth/jwt";
import { verifyPassword } from "@/lib/auth/password";
import { checkRateLimit, getClientIp } from "@/lib/auth/rate-limit";
import { forgotPasswordVerifySchema } from "@/lib/validators/auth";
import { writeAuditLog } from "@/lib/audit";

const MAX_FAILED_OTP_ATTEMPTS = 5;

export async function POST(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const ip = getClientIp(request);
  const ipRl = checkRateLimit(`verify-otp-ip:${ip}`, 15, 60_000);
  if (!ipRl.allowed) {
    return NextResponse.json(
      { error: `Too many verification attempts. Retry in ${ipRl.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  try {
    const body = await request.json();
    const parsed = forgotPasswordVerifySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid verification input" },
        { status: 400 }
      );
    }

    const { email, code } = parsed.data;
    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, roleName: true, status: true },
    });

    if (!user || user.status !== "ACTIVE" || user.roleName === "SUPER_ADMIN") {
      return NextResponse.json(
        { error: "Invalid or expired verification code" },
        { status: 400 }
      );
    }

    const otpKey = `pwdreset:${user.id}`;
    const otp = await prisma.otpCode.findFirst({
      where: {
        phone: otpKey,
        consumed: false,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: "desc" },
    });

    if (!otp) {
      return NextResponse.json(
        { error: "Verification code expired or not found. Please request a new code." },
        { status: 400 }
      );
    }

    const failedAttempts = await prisma.auditLog.count({
      where: {
        action: "PASSWORD_RESET_OTP_FAILED",
        entityType: "OtpCode",
        entityId: otp.id,
      },
    });

    if (failedAttempts >= MAX_FAILED_OTP_ATTEMPTS) {
      await prisma.otpCode.update({
        where: { id: otp.id },
        data: { consumed: true },
      });
      return NextResponse.json(
        { error: "Too many incorrect attempts. Please request a new verification code." },
        { status: 429 }
      );
    }

    const matches = await verifyPassword(code, otp.codeHash);
    if (!matches) {
      await writeAuditLog({
        actorId: user.id,
        actorRole: user.roleName,
        action: "PASSWORD_RESET_OTP_FAILED",
        entityType: "OtpCode",
        entityId: otp.id,
        ipAddress: ip,
      });

      const remaining = Math.max(0, MAX_FAILED_OTP_ATTEMPTS - (failedAttempts + 1));
      if (remaining === 0) {
        await prisma.otpCode.update({
          where: { id: otp.id },
          data: { consumed: true },
        });
      }

      return NextResponse.json(
        {
          error:
            remaining > 0
              ? `Incorrect verification code (${remaining} attempt${remaining === 1 ? "" : "s"} left).`
              : "Too many incorrect attempts. Please request a new verification code.",
        },
        { status: 400 }
      );
    }

    const resetToken = await signPasswordResetToken({
      sub: user.id,
      otpId: otp.id,
      email: user.email,
    });

    return NextResponse.json({
      verified: true,
      resetToken,
    });
  } catch (err) {
    console.error("Verify reset OTP error:", err);
    return NextResponse.json(
      { error: "Unable to verify code" },
      { status: 500 }
    );
  }
}
