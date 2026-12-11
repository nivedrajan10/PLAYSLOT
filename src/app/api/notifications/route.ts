import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/session";
import { verifyCsrfOrigin } from "@/lib/auth/csrf";
import { dispatchNotification } from "@/lib/notifications/mailer";
import { minutesToTime12 } from "@/lib/utils";

async function generateOneHourReminders(userId: string, userEmail: string) {
  const now = new Date();
  const in75Min = new Date(now.getTime() + 75 * 60_000);

  const upcomingSlots = await prisma.bookingSlot.findMany({
    where: {
      booking: { userId, status: "CONFIRMED" },
      startTimeUtc: { gt: now, lte: in75Min },
    },
    include: {
      booking: { include: { venue: true } },
      court: true,
    },
  });

  for (const slot of upcomingSlots) {
    const existing = await prisma.notification.findFirst({
      where: {
        userId,
        type: "REMINDER_1H",
        meta: slot.bookingId,
      },
    });
    if (!existing) {
      await prisma.notification.create({
        data: {
          userId,
          type: "REMINDER_1H",
          title: `Game Reminder in < 1 Hour!`,
          message: `Your match at ${slot.booking.venue.name} (${slot.court.name}) starts at ${minutesToTime12(slot.startMinute)}.`,
          link: "/bookings",
          meta: slot.bookingId,
        },
      });
      await dispatchNotification({
        userId,
        email: userEmail,
        type: "SYSTEM",
        title: `1-Hour Game Reminder: ${slot.booking.bookingCode}`,
        message: `See you at ${slot.booking.venue.name} at ${minutesToTime12(slot.startMinute)}.`,
        emailSubject: `Game starts soon at ${slot.booking.venue.name}`,
      }).catch(() => {});
    }
  }
}

export async function GET() {
  const { user, error } = await requireRole(["USER", "VENUE_ADMIN", "SUPER_ADMIN"]);
  if (error) return error;

  if (user.role === "USER") {
    await generateOneHourReminders(user.id, user.email);
  }

  const [notifications, emailLogs] = await Promise.all([
    prisma.notification.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 40,
    }),
    prisma.emailLog.findMany({
      where: { toEmail: user.email },
      orderBy: { createdAt: "desc" },
      take: 15,
    }),
  ]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  return NextResponse.json({ notifications, emailLogs, unreadCount });
}

export async function POST(request: Request) {
  const csrfError = verifyCsrfOrigin(request);
  if (csrfError) return csrfError;

  const { user, error } = await requireRole(["USER", "VENUE_ADMIN", "SUPER_ADMIN"]);
  if (error) return error;

  await prisma.notification.updateMany({
    where: { userId: user.id, isRead: false },
    data: { isRead: true },
  });

  return NextResponse.json({ markedRead: true });
}
