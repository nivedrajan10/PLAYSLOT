import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { verifyCsrfOrigin } from "@/lib/auth/csrf";
import { checkRateLimit, getClientIp } from "@/lib/auth/rate-limit";
import { lockSlotsAtomically, SlotConflictError } from "@/lib/slots/engine";

const lockSchema = z.object({
  courtId: z.string().min(1),
  slotDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startMinutes: z.array(z.number().int().min(0).max(1410)).min(1).max(12),
});

export async function GET(request: Request) {
  const { user, error } = await requireRole(["USER"]);
  if (error) return error;

  const url = new URL(request.url);
  const lockGroupId = url.searchParams.get("lockGroupId") ?? "";
  if (!lockGroupId) {
    return NextResponse.json({ error: "lockGroupId required" }, { status: 400 });
  }

  const locks = await prisma.slotLock.findMany({
    where: {
      lockGroupId,
      userId: user.id,
      expiresAt: { gt: new Date() },
    },
    include: {
      court: {
        include: {
          sport: true,
          venue: true,
        },
      },
    },
    orderBy: { startMinute: "asc" },
  });

  if (locks.length === 0) {
    return NextResponse.json(
      { error: "Slot hold expired or not found" },
      { status: 404 }
    );
  }

  const setting = await prisma.platformSetting.findUnique({ where: { id: "default" } });
  const gstPercent = setting?.gstPercent ?? 18;
  const subtotalInr = locks.reduce((s, l) => s + l.priceInr, 0);
  const gstInr = Math.round(subtotalInr * (gstPercent / 100) * 100) / 100;

  return NextResponse.json({
    lockGroupId,
    expiresAt: locks[0].expiresAt.toISOString(),
    venue: locks[0].court.venue,
    court: locks[0].court,
    locks,
    pricing: {
      subtotalInr,
      gstPercent,
      gstInr,
      totalInr: Math.round((subtotalInr + gstInr) * 100) / 100,
    },
  });
}

export async function POST(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const { user, error } = await requireRole(["USER"]);
  if (error) return error;

  const rl = checkRateLimit(`lock:${user.id}:${getClientIp(request)}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many lock attempts" }, { status: 429 });
  }

  try {
    const body = await request.json();
    const parsed = lockSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid slot selection" },
        { status: 400 }
      );
    }

    const result = await lockSlotsAtomically({
      userId: user.id,
      courtId: parsed.data.courtId,
      slotDate: parsed.data.slotDate,
      startMinutes: parsed.data.startMinutes,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof SlotConflictError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    console.error("Slot lock error:", err);
    return NextResponse.json({ error: "Failed to lock slots" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const { user, error } = await requireRole(["USER"]);
  if (error) return error;

  const url = new URL(request.url);
  const lockGroupId = url.searchParams.get("lockGroupId") ?? "";
  await prisma.slotLock.deleteMany({
    where: { lockGroupId, userId: user.id },
  });

  return NextResponse.json({ released: true });
}
