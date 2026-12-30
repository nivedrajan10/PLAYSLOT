import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyCsrfOrigin } from "@/lib/auth/csrf";
import { hashPassword } from "@/lib/auth/password";
import { checkRateLimit, getClientIp } from "@/lib/auth/rate-limit";
import { forgotPasswordRequestSchema } from "@/lib/validators/auth";
import { isEmailDeliveryConfigured, sendEmail } from "@/lib/notifications/mailer";
import { writeAuditLog } from "@/lib/audit";

const OTP_EXPIRY_MINUTES = 10;
const RESEND_COOLDOWN_MS = 45_000;

export async function POST(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const ip = getClientIp(request);
  const ipRl = checkRateLimit(`forgot-pwd-ip:${ip}`, 10, 60_000);
  if (!ipRl.allowed) {
    return NextResponse.json(
      { error: `Too many requests. Try again in ${ipRl.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  try {
    const body = await request.json();
    const parsed = forgotPasswordRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Enter a valid email address" },
        { status: 400 }
      );
    }

    const email = parsed.data.email;
    const isProd = process.env.NODE_ENV === "production";
    if (isProd && !isEmailDeliveryConfigured()) {
      return NextResponse.json(
        {
          error:
            "Email verification is not configured on this server yet. Add RESEND_API_KEY or SMTP settings (e.g. Gmail SMTP) in Vercel Environment Variables to send reset codes.",
        },
        { status: 503 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        name: true,
        roleName: true,
        status: true,
      },
    });

    if (user && user.status === "ACTIVE" && user.roleName !== "SUPER_ADMIN") {
      const otpKey = `pwdreset:${user.id}`;
      const latestOtp = await prisma.otpCode.findFirst({
        where: { phone: otpKey, consumed: false },
        orderBy: { createdAt: "desc" },
      });

      if (
        latestOtp &&
        Date.now() - latestOtp.createdAt.getTime() < RESEND_COOLDOWN_MS
      ) {
        const waitSec = Math.ceil(
          (RESEND_COOLDOWN_MS - (Date.now() - latestOtp.createdAt.getTime())) / 1000
        );
        return NextResponse.json(
          { error: `Please wait ${waitSec}s before requesting another code.` },
          { status: 429 }
        );
      }

      const code = crypto.randomInt(100000, 1000000).toString();
      const codeHash = await hashPassword(code);
      const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

      await prisma.$transaction([
        prisma.otpCode.updateMany({
          where: { phone: otpKey, consumed: false },
          data: { consumed: true },
        }),
        prisma.otpCode.create({
          data: {
            phone: otpKey,
            codeHash,
            expiresAt,
          },
        }),
      ]);

      const emailResult = await sendEmail({
        to: user.email,
        subject: "PlaySlot Password Reset Verification Code",
        html: `
          <div style="font-family:system-ui,-apple-system,sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px;">
            <h2 style="margin:0 0 12px;color:#111827;">Reset your PlaySlot password</h2>
            <p style="color:#374151;line-height:1.5;">Hi ${user.name},</p>
            <p style="color:#374151;line-height:1.5;">Use this 6-digit verification code to reset your PlaySlot password. It expires in <strong>${OTP_EXPIRY_MINUTES} minutes</strong>:</p>
            <div style="margin:20px 0;padding:16px;text-align:center;background:#f3f4f6;border-radius:10px;font-size:30px;font-weight:800;letter-spacing:8px;color:#10b981;">
              ${code}
            </div>
            <p style="color:#6b7280;font-size:13px;">If you did not request a password reset, you can safely ignore this email.</p>
          </div>
        `,
      });

      if (isProd && !emailResult.delivered) {
        return NextResponse.json(
          {
            error:
              "Could not send verification email right now. Please verify your email provider settings.",
          },
          { status: 503 }
        );
      }

      if (!isProd && !emailResult.delivered) {
        console.info(
          `[PlaySlot Dev Password Reset] Verification code for ${user.email}: ${code}`
        );
      }

      await writeAuditLog({
        actorId: user.id,
        actorRole: user.roleName,
        action: "PASSWORD_RESET_REQUESTED",
        entityType: "User",
        entityId: user.id,
        ipAddress: ip,
      });
    }

    return NextResponse.json({
      sent: true,
      expiresInMinutes: OTP_EXPIRY_MINUTES,
      message:
        "If an active account exists for that email, a 6-digit verification code has been sent (valid for 10 minutes).",
    });
  } catch (err) {
    console.error("Forgot password error:", err);
    return NextResponse.json(
      { error: "Unable to process password reset request" },
      { status: 500 }
    );
  }
}
