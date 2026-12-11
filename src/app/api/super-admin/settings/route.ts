import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { verifyCsrfOrigin } from "@/lib/auth/csrf";
import { writeAuditLog } from "@/lib/audit";

const settingsSchema = z.object({
  commissionPercent: z.coerce.number().min(0).max(40),
  gstPercent: z.coerce.number().min(0).max(28),
  slotLockMinutes: z.coerce.number().int().min(5).max(15),
  supportEmail: z.string().email(),
});

export async function GET() {
  const { error } = await requireRole(["SUPER_ADMIN"]);
  if (error) return error;

  const settings = await prisma.platformSetting.upsert({
    where: { id: "default" },
    update: {},
    create: { id: "default" },
  });
  return NextResponse.json({ settings });
}

export async function PATCH(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const { user, error } = await requireRole(["SUPER_ADMIN"]);
  if (error) return error;

  const body = await request.json();
  const parsed = settingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid settings" },
      { status: 400 }
    );
  }

  const settings = await prisma.platformSetting.upsert({
    where: { id: "default" },
    update: parsed.data,
    create: { id: "default", ...parsed.data },
  });

  await writeAuditLog({
    actorId: user.id,
    actorRole: user.role,
    action: "PLATFORM_SETTINGS_UPDATED",
    entityType: "PlatformSetting",
    entityId: "default",
    metadata: parsed.data,
  });

  return NextResponse.json({ settings });
}
