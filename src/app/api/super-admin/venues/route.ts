import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { verifyCsrfOrigin } from "@/lib/auth/csrf";
import { writeAuditLog } from "@/lib/audit";

const venueStatusSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["APPROVED", "PENDING", "REJECTED", "SUSPENDED"]),
});

export async function GET() {
  const { error } = await requireRole(["SUPER_ADMIN"]);
  if (error) return error;

  const venues = await prisma.venue.findMany({
    include: {
      owner: { select: { name: true, email: true } },
      _count: { select: { courts: true, bookings: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ venues });
}

export async function PATCH(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const { user, error } = await requireRole(["SUPER_ADMIN"]);
  if (error) return error;

  const body = await request.json();
  const parsed = venueStatusSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const venue = await prisma.venue.update({
    where: { id: parsed.data.id },
    data: { status: parsed.data.status },
  });

  await writeAuditLog({
    actorId: user.id,
    actorRole: user.role,
    action: "VENUE_STATUS_UPDATED",
    entityType: "Venue",
    entityId: venue.id,
    metadata: { status: venue.status },
  });

  return NextResponse.json({ venue });
}
