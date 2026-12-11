import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { verifyCsrfOrigin } from "@/lib/auth/csrf";
import { writeAuditLog } from "@/lib/audit";
import { getPaymentProvider } from "@/lib/payments/provider";
import { dispatchNotification } from "@/lib/notifications/mailer";

const resolveDisputeSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["IN_REVIEW", "RESOLVED_REFUND", "DISMISSED"]),
  resolutionNotes: z.string().min(2).max(500),
  refundAmountInr: z.coerce.number().min(0).optional(),
});

export async function GET() {
  const { error } = await requireRole(["SUPER_ADMIN"]);
  if (error) return error;

  const disputes = await prisma.disputeReport.findMany({
    include: {
      reporter: { select: { name: true, email: true } },
      booking: {
        select: {
          id: true,
          bookingCode: true,
          totalInr: true,
          venue: { select: { name: true } },
          payments: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ disputes });
}

export async function PATCH(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const { user, error } = await requireRole(["SUPER_ADMIN"]);
  if (error) return error;

  const body = await request.json();
  const parsed = resolveDisputeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid dispute update" },
      { status: 400 }
    );
  }

  const dispute = await prisma.disputeReport.findUnique({
    where: { id: parsed.data.id },
    include: {
      reporter: true,
      booking: { include: { payments: true } },
    },
  });
  if (!dispute) {
    return NextResponse.json({ error: "Dispute not found" }, { status: 404 });
  }

  if (parsed.data.status === "RESOLVED_REFUND") {
    const capturedPayment = dispute.booking.payments.find(
      (p) => p.status === "CAPTURED"
    );
    const refundAmt = Math.min(
      parsed.data.refundAmountInr ?? dispute.booking.totalInr,
      dispute.booking.totalInr
    );

    if (capturedPayment && refundAmt > 0) {
      const provider = getPaymentProvider();
      const refundRes = await provider.refundPayment({
        paymentId: capturedPayment.providerPaymentId ?? capturedPayment.providerOrderId,
        amountInr: refundAmt,
        reason: parsed.data.resolutionNotes,
      });

      await prisma.refund.create({
        data: {
          bookingId: dispute.bookingId,
          paymentId: capturedPayment.id,
          amountInr: refundAmt,
          reason: `Dispute resolution: ${parsed.data.resolutionNotes}`,
          providerRefundId: refundRes.providerRefundId,
          status: refundRes.status,
          processedById: user.id,
        },
      });
    }
  }

  const updated = await prisma.disputeReport.update({
    where: { id: dispute.id },
    data: {
      status: parsed.data.status,
      resolutionNotes: parsed.data.resolutionNotes,
      resolvedById: user.id,
      resolvedAt: new Date(),
    },
  });

  await dispatchNotification({
    userId: dispute.reporterId,
    email: dispute.reporter.email,
    type: "DISPUTE",
    title: `Dispute Update for ${dispute.booking.bookingCode}`,
    message: `Status: ${parsed.data.status}. Note: ${parsed.data.resolutionNotes}`,
    link: "/bookings",
    emailSubject: `PlaySlot Dispute Update: ${dispute.booking.bookingCode}`,
  });

  await writeAuditLog({
    actorId: user.id,
    actorRole: user.role,
    action: "DISPUTE_UPDATED",
    entityType: "DisputeReport",
    entityId: updated.id,
    metadata: { status: updated.status },
  });

  return NextResponse.json({ dispute: updated });
}
