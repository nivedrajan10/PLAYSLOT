import { redirect } from "next/navigation";
import { PublicShell } from "@/components/layout/public-shell";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { ProfileClient } from "./profile-client";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login?next=/profile");
  }

  const [dbUser, unreadNotifications] = await Promise.all([
    prisma.user.findUnique({
      where: { id: user.id },
      select: {
        name: true,
        email: true,
        phone: true,
        city: true,
        passwordHash: true,
      },
    }),
    prisma.notification.count({
      where: { userId: user.id, isRead: false },
    }),
  ]);

  if (!dbUser) {
    redirect("/login");
  }

  return (
    <PublicShell user={user} unreadNotifications={unreadNotifications}>
      <ProfileClient
        user={{
          name: dbUser.name,
          email: dbUser.email,
          phone: dbUser.phone,
          city: dbUser.city,
          hasPassword: Boolean(dbUser.passwordHash),
        }}
      />
    </PublicShell>
  );
}
