import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { verifyCsrfOrigin } from "@/lib/auth/csrf";

const favSchema = z.object({
  venueId: z.string().min(1),
});

export async function GET() {
  const { user, error } = await requireRole(["USER"]);
  if (error) return error;

  const favorites = await prisma.favorite.findMany({
    where: { userId: user.id },
    include: {
      venue: {
        include: {
          courts: { where: { isActive: true }, include: { sport: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ favorites });
}

export async function POST(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const { user, error } = await requireRole(["USER"]);
  if (error) return error;

  const body = await request.json();
  const parsed = favSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "venueId required" }, { status: 400 });
  }

  const existing = await prisma.favorite.findUnique({
    where: {
      userId_venueId: { userId: user.id, venueId: parsed.data.venueId },
    },
  });

  if (existing) {
    await prisma.favorite.delete({ where: { id: existing.id } });
    return NextResponse.json({ favorited: false });
  }

  await prisma.favorite.create({
    data: { userId: user.id, venueId: parsed.data.venueId },
  });
  return NextResponse.json({ favorited: true });
}
