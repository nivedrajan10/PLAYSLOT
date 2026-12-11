import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { verifyCsrfOrigin } from "@/lib/auth/csrf";

const ruleSchema = z.object({
  courtId: z.string().min(1),
  name: z.string().min(2).max(80),
  ruleType: z.enum(["PEAK", "OFF_PEAK", "WEEKEND", "HOLIDAY"]),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).min(1),
  startMinute: z.coerce.number().int().min(0).max(1410),
  endMinute: z.coerce.number().int().min(30).max(1440),
  priceInr: z.coerce.number().int().min(50).optional().nullable(),
  multiplier: z.coerce.number().min(0.3).max(5).optional().nullable(),
  priority: z.coerce.number().int().min(1).max(100).default(15),
});

export async function POST(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const { user, error } = await requireRole(["VENUE_ADMIN"]);
  if (error) return error;

  const body = await request.json();
  const parsed = ruleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid pricing rule" },
      { status: 400 }
    );
  }

  const court = await prisma.court.findFirst({
    where: { id: parsed.data.courtId, venue: { ownerId: user.id } },
  });
  if (!court) {
    return NextResponse.json({ error: "Court not found" }, { status: 404 });
  }

  const rule = await prisma.pricingRule.create({
    data: {
      courtId: parsed.data.courtId,
      name: parsed.data.name,
      ruleType: parsed.data.ruleType,
      daysOfWeek: JSON.stringify(parsed.data.daysOfWeek),
      startMinute: parsed.data.startMinute,
      endMinute: parsed.data.endMinute,
      priceInr: parsed.data.priceInr ?? null,
      multiplier: parsed.data.multiplier ?? null,
      priority: parsed.data.priority,
    },
  });

  return NextResponse.json({ rule }, { status: 201 });
}

export async function DELETE(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const { user, error } = await requireRole(["VENUE_ADMIN"]);
  if (error) return error;

  const url = new URL(request.url);
  const id = url.searchParams.get("id") ?? "";
  const rule = await prisma.pricingRule.findFirst({
    where: { id, court: { venue: { ownerId: user.id } } },
  });
  if (!rule) {
    return NextResponse.json({ error: "Rule not found" }, { status: 404 });
  }

  await prisma.pricingRule.delete({ where: { id } });
  return NextResponse.json({ deleted: true });
}
