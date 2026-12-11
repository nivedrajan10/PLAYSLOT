import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { verifyCsrfOrigin } from "@/lib/auth/csrf";

const splitSchema = z.object({
  totalShares: z.coerce.number().int().min(2).max(22),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const { user, error } = await requireRole(["USER"]);
  if (error) return error;

  const { id } = await context.params;
  const body = await request.json();
  const parsed = splitSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter 2 to 22 players" }, { status: 400 });
  }

  const booking = await prisma.booking.findFirst({
    where: { id, userId: user.id, status: "CONFIRMED" },
  });
  if (!booking) {
    return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  }

  const token = `split_${crypto.randomBytes(8).toString("hex")}`;
  const shareAmount = Math.round((booking.totalInr / parsed.data.totalShares) * 100) / 100;

  const invite = await prisma.splitInvite.create({
    data: {
      bookingId: booking.id,
      token,
      totalShares: parsed.data.totalShares,
      shareAmount,
      paidShares: 1,
      participants: JSON.stringify([
        {
          name: user.name,
          email: user.email,
          paid: true,
          paidAt: new Date().toISOString(),
        },
      ]),
    },
  });

  return NextResponse.json({ invite, sharePath: `/invite/${token}` }, { status: 201 });
}
