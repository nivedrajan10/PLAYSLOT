import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { verifyCsrfOrigin } from "@/lib/auth/csrf";
import { safeJsonParse } from "@/lib/utils";

const joinSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const invite = await prisma.splitInvite.findUnique({
    where: { token },
    include: {
      booking: {
        include: {
          venue: { select: { name: true, city: true, address: true } },
          user: { select: { name: true } },
          slots: { include: { court: { include: { sport: true } } } },
        },
      },
    },
  });

  if (!invite) {
    return NextResponse.json({ error: "Invite link not found" }, { status: 404 });
  }

  return NextResponse.json({ invite });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const { token } = await context.params;
  const body = await request.json();
  const parsed = joinSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Valid name and email required" }, { status: 400 });
  }

  const invite = await prisma.splitInvite.findUnique({ where: { token } });
  if (!invite) {
    return NextResponse.json({ error: "Invite not found" }, { status: 404 });
  }

  if (invite.paidShares >= invite.totalShares) {
    return NextResponse.json({ error: "All shares are already settled" }, { status: 400 });
  }

  const list = safeJsonParse<
    { name: string; email: string; paid: boolean; paidAt: string }[]
  >(invite.participants, []);
  list.push({
    name: parsed.data.name,
    email: parsed.data.email,
    paid: true,
    paidAt: new Date().toISOString(),
  });

  const updated = await prisma.splitInvite.update({
    where: { id: invite.id },
    data: {
      paidShares: { increment: 1 },
      participants: JSON.stringify(list),
    },
  });

  return NextResponse.json({ invite: updated });
}
