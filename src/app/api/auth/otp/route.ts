import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { otpRequestSchema, otpVerifySchema } from "@/lib/validators/auth";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { attachSessionCookie } from "@/lib/auth/session";
import { checkRateLimit, getClientIp } from "@/lib/auth/rate-limit";
import { verifyCsrfOrigin } from "@/lib/auth/csrf";
import type { UserRole } from "@/lib/auth/jwt";

export async function POST(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const ip = getClientIp(request);
  const rl = checkRateLimit(`otp:${ip}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many OTP requests. Retry in ${rl.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  try {
    const body = await request.json();

    // Verify OTP flow if `code` is provided
    if (body && typeof body.code === "string") {
      const parsed = otpVerifySchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? "Invalid OTP input" },
          { status: 400 }
        );
      }

      const phone = parsed.data.phone.trim();
      const record = await prisma.otpCode.findFirst({
        where: {
          phone,
          consumed: false,
          expiresAt: { gt: new Date() },
        },
        orderBy: { createdAt: "desc" },
      });

      if (!record || !(await verifyPassword(parsed.data.code, record.codeHash))) {
        return NextResponse.json(
          { error: "Invalid or expired OTP code" },
          { status: 401 }
        );
      }

      await prisma.otpCode.update({
        where: { id: record.id },
        data: { consumed: true },
      });

      let user = await prisma.user.findUnique({ where: { phone } });
      if (user && user.roleName !== "USER") {
        return NextResponse.json(
          { error: "Phone OTP login is only available for Player accounts" },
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
        const cleanDigits = phone.replace(/[^0-9]/g, "");
        user = await prisma.user.create({
          data: {
            name: parsed.data.name ?? `Player ${cleanDigits.slice(-4)}`,
            email: `phone_${cleanDigits}@playslot.local`,
            phone,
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
    }

    // Request OTP flow
    const parsed = otpRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid phone number" },
        { status: 400 }
      );
    }

    const phone = parsed.data.phone.trim();
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const codeHash = await hashPassword(code);

    await prisma.otpCode.create({
      data: {
        phone,
        codeHash,
        expiresAt: new Date(Date.now() + 5 * 60_000),
      },
    });

    // In local dev/test mode, return demoOtp so the UI can show a toast hint
    const devMode = process.env.NODE_ENV !== "production";
    return NextResponse.json({
      sent: true,
      message: "OTP sent to your phone number (valid for 5 minutes).",
      ...(devMode ? { devOtp: code } : {}),
    });
  } catch (err) {
    console.error("OTP error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
