import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { verifyCsrfOrigin } from "@/lib/auth/csrf";

const reviewSchema = z.object({
  bookingId: z.string().min(1),
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().min(4).max(500),
});

export async function POST(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const { user, error } = await requireRole(["USER"]);
  if (error) return error;

  const body = await request.json();
  const parsed = reviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid review" },
      { status: 400 }
    );
  }

  const booking = await prisma.booking.findFirst({
    where: {
      id: parsed.data.bookingId,
      userId: user.id,
      status: { in: ["COMPLETED", "CONFIRMED"] },
    },
    include: { review: true },
  });

  if (!booking) {
    return NextResponse.json({ error: "Eligible booking not found" }, { status: 404 });
  }
  if (booking.review) {
    return NextResponse.json({ error: "Review already submitted" }, { status: 409 });
  }

  const review = await prisma.review.create({
    data: {
      userId: user.id,
      venueId: booking.venueId,
      bookingId: booking.id,
      rating: parsed.data.rating,
      comment: parsed.data.comment,
    },
  });

  const stats = await prisma.review.aggregate({
    where: { venueId: booking.venueId },
    _avg: { rating: true },
    _count: { rating: true },
  });

  await prisma.venue.update({
    where: { id: booking.venueId },
    data: {
      ratingAvg: Math.round((stats._avg.rating ?? 0) * 10) / 10,
      reviewCount: stats._count.rating,
    },
  });

  return NextResponse.json({ review }, { status: 201 });
}
