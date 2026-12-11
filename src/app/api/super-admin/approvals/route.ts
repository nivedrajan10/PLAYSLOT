import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { verifyCsrfOrigin } from "@/lib/auth/csrf";
import { writeAuditLog } from "@/lib/audit";
import { dispatchNotification } from "@/lib/notifications/mailer";

const approvalActionSchema = z.object({
  targetType: z.enum(["USER", "VENUE"]),
  targetId: z.string().min(1),
  decision: z.enum(["APPROVE", "REJECT"]),
  reason: z.string().max(300).optional(),
});

export async function GET() {
  const { error } = await requireRole(["SUPER_ADMIN"]);
  if (error) return error;

  const [pendingAdmins, pendingVenues] = await Promise.all([
    prisma.user.findMany({
      where: { roleName: "VENUE_ADMIN", status: "PENDING_APPROVAL" },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        city: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.venue.findMany({
      where: { status: "PENDING" },
      include: {
        owner: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return NextResponse.json({ pendingAdmins, pendingVenues });
}

export async function POST(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const { user, error } = await requireRole(["SUPER_ADMIN"]);
  if (error) return error;

  const body = await request.json();
  const parsed = approvalActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid payload" },
      { status: 400 }
    );
  }

  const { targetType, targetId, decision, reason } = parsed.data;

  if (targetType === "USER") {
    const nextStatus = decision === "APPROVE" ? "ACTIVE" : "REJECTED";
    const updated = await prisma.user.update({
      where: { id: targetId },
      data: { status: nextStatus },
    });

    await dispatchNotification({
      userId: updated.id,
      email: updated.email,
      type: "APPROVAL",
      title:
        decision === "APPROVE"
          ? "Venue Admin Account Approved"
          : "Venue Admin Application Rejected",
      message:
        decision === "APPROVE"
          ? "Your Venue Partner account is now active. Sign in at /admin/login to list your venues."
          : `Application declined${reason ? `: ${reason}` : "."}`,
      link: "/admin/login",
      emailSubject: `PlaySlot Partner Status: ${nextStatus}`,
    });

    await writeAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: decision === "APPROVE" ? "VENUE_ADMIN_APPROVED" : "VENUE_ADMIN_REJECTED",
      entityType: "User",
      entityId: updated.id,
      metadata: { reason },
    });

    return NextResponse.json({ updated });
  }

  const nextStatus = decision === "APPROVE" ? "APPROVED" : "REJECTED";
  const venue = await prisma.venue.update({
    where: { id: targetId },
    data: {
      status: nextStatus,
      rejectionReason: decision === "REJECT" ? reason ?? "Did not meet verification criteria" : null,
    },
    include: { owner: true },
  });

  await dispatchNotification({
    userId: venue.ownerId,
    email: venue.owner.email,
    type: "APPROVAL",
    title: `Venue ${decision === "APPROVE" ? "Approved" : "Rejected"}: ${venue.name}`,
    message:
      decision === "APPROVE"
        ? `${venue.name} is now live for player bookings on PlaySlot!`
        : `${venue.name} was not approved${reason ? `: ${reason}` : "."}`,
    link: "/admin/venues",
    emailSubject: `PlaySlot Venue Review: ${venue.name}`,
  });

  await writeAuditLog({
    actorId: user.id,
    actorRole: user.role,
    action: decision === "APPROVE" ? "VENUE_APPROVED" : "VENUE_REJECTED",
    entityType: "Venue",
    entityId: venue.id,
    metadata: { venueName: venue.name, reason },
  });

  return NextResponse.json({ venue });
}
