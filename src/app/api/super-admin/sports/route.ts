import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { verifyCsrfOrigin } from "@/lib/auth/csrf";
import { writeAuditLog } from "@/lib/audit";
import { slugify } from "@/lib/utils";

const sportCreateSchema = z.object({
  name: z.string().min(2).max(50),
  emoji: z.string().min(1).max(8).default("🏅"),
  icon: z.string().min(1).max(40).default("Trophy"),
  description: z.string().max(300).optional(),
  rules: z.string().max(500).optional(),
  defaultDurationMin: z.coerce.number().int().refine((n) => [30, 60, 90].includes(n), {
    message: "Duration must be 30, 60, or 90 minutes",
  }),
});

const sportPatchSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(2).max(50).optional(),
  emoji: z.string().min(1).max(8).optional(),
  description: z.string().max(300).optional(),
  rules: z.string().max(500).optional(),
  defaultDurationMin: z.coerce.number().int().optional(),
  isActive: z.boolean().optional(),
});

export async function GET() {
  const { error } = await requireRole(["SUPER_ADMIN"]);
  if (error) return error;

  const sports = await prisma.sport.findMany({
    include: { _count: { select: { courts: true } } },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
  return NextResponse.json({ sports });
}

export async function POST(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const { user, error } = await requireRole(["SUPER_ADMIN"]);
  if (error) return error;

  const body = await request.json();
  const parsed = sportCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid sport input" },
      { status: 400 }
    );
  }

  const slug = slugify(parsed.data.name);
  const existing = await prisma.sport.findFirst({
    where: { OR: [{ slug }, { name: parsed.data.name }] },
  });
  if (existing) {
    return NextResponse.json({ error: "Sport already exists" }, { status: 409 });
  }

  const maxOrder = await prisma.sport.aggregate({ _max: { sortOrder: true } });
  const sport = await prisma.sport.create({
    data: {
      ...parsed.data,
      slug,
      sortOrder: (maxOrder._max.sortOrder ?? 0) + 1,
    },
  });

  await writeAuditLog({
    actorId: user.id,
    actorRole: user.role,
    action: "SPORT_CREATED",
    entityType: "Sport",
    entityId: sport.id,
    metadata: { name: sport.name },
  });

  return NextResponse.json({ sport }, { status: 201 });
}

export async function PATCH(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const { user, error } = await requireRole(["SUPER_ADMIN"]);
  if (error) return error;

  const body = await request.json();
  const parsed = sportPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid sport update" },
      { status: 400 }
    );
  }

  const { id, ...rest } = parsed.data;
  const sport = await prisma.sport.update({
    where: { id },
    data: rest,
  });

  await writeAuditLog({
    actorId: user.id,
    actorRole: user.role,
    action: "SPORT_UPDATED",
    entityType: "Sport",
    entityId: sport.id,
    metadata: rest,
  });

  return NextResponse.json({ sport });
}
