import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { verifyCsrfOrigin } from "@/lib/auth/csrf";

const blockSchema = z.object({
  courtId: z.string().min(1),
  slotDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startMinute: z.coerce.number().int().min(0).max(1410),
  endMinute: z.coerce.number().int().min(30).max(1440),
  reason: z.string().min(2).max(200).default("Maintenance"),
});

export async function POST(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const { user, error } = await requireRole(["VENUE_ADMIN"]);
  if (error) return error;

  const body = await request.json();
  const parsed = blockSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid block input" },
      { status: 400 }
    );
  }

  const court = await prisma.court.findFirst({
    where: { id: parsed.data.courtId, venue: { ownerId: user.id } },
  });
  if (!court) {
    return NextResponse.json({ error: "Court not found" }, { status: 404 });
  }

  const block = await prisma.blockedSlot.create({
    data: {
      ...parsed.data,
      createdById: user.id,
    },
  });

  return NextResponse.json({ block }, { status: 201 });
}

export async function DELETE(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const { user, error } = await requireRole(["VENUE_ADMIN"]);
  if (error) return error;

  const url = new URL(request.url);
  const id = url.searchParams.get("id") ?? "";
  const block = await prisma.blockedSlot.findFirst({
    where: { id, court: { venue: { ownerId: user.id } } },
  });
  if (!block) {
    return NextResponse.json({ error: "Blocked slot not found" }, { status: 404 });
  }

  await prisma.blockedSlot.delete({ where: { id } });
  return NextResponse.json({ deleted: true });
}
