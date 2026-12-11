import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { verifyCsrfOrigin } from "@/lib/auth/csrf";
import { writeAuditLog } from "@/lib/audit";

const userPatchSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["ACTIVE", "SUSPENDED", "BANNED", "PENDING_APPROVAL"]),
});

export async function GET(request: Request) {
  const { error } = await requireRole(["SUPER_ADMIN"]);
  if (error) return error;

  const url = new URL(request.url);
  const role = url.searchParams.get("role") || undefined;
  const q = url.searchParams.get("q")?.trim() || undefined;

  const users = await prisma.user.findMany({
    where: {
      ...(role ? { roleName: role } : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q } },
              { email: { contains: q } },
              { city: { contains: q } },
            ],
          }
        : {}),
    },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      roleName: true,
      status: true,
      city: true,
      createdAt: true,
      _count: { select: { bookings: true, ownedVenues: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ users });
}

export async function PATCH(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const { user, error } = await requireRole(["SUPER_ADMIN"]);
  if (error) return error;

  const body = await request.json();
  const parsed = userPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  if (parsed.data.id === user.id) {
    return NextResponse.json(
      { error: "Cannot suspend or ban your own Super Admin account" },
      { status: 400 }
    );
  }

  const updated = await prisma.user.update({
    where: { id: parsed.data.id },
    data: { status: parsed.data.status },
    select: { id: true, name: true, email: true, roleName: true, status: true },
  });

  await writeAuditLog({
    actorId: user.id,
    actorRole: user.role,
    action: "USER_STATUS_UPDATED",
    entityType: "User",
    entityId: updated.id,
    metadata: { status: updated.status },
  });

  return NextResponse.json({ user: updated });
}
