import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("Running idempotent PlaySlot production bootstrap...");

  await prisma.platformSetting.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      commissionPercent: 10,
      gstPercent: 18,
      slotLockMinutes: 8,
      supportEmail: "support@playslot.in",
    },
  });

  const [, venueAdminRole, superAdminRole] = await Promise.all([
    prisma.role.upsert({
      where: { name: "USER" },
      update: {},
      create: {
        name: "USER",
        description: "Player who searches by place, checks availability, and books slots",
        permissions: JSON.stringify([
          "venue:read",
          "booking:create",
          "booking:manage_own",
          "review:create",
        ]),
      },
    }),
    prisma.role.upsert({
      where: { name: "VENUE_ADMIN" },
      update: {},
      create: {
        name: "VENUE_ADMIN",
        description: "Sole authorized Admin who manages sports centers, courts, and slots",
        permissions: JSON.stringify([
          "venue:manage_own",
          "court:manage",
          "booking:manage_venue",
          "enterprise:manage",
        ]),
      },
    }),
    prisma.role.upsert({
      where: { name: "SUPER_ADMIN" },
      update: {},
      create: {
        name: "SUPER_ADMIN",
        description: "Platform governance & sports catalog administrator",
        permissions: JSON.stringify(["*"]),
      },
    }),
  ]);

  const adminEmail = (process.env.ADMIN_EMAIL || "admin@playslot.in").toLowerCase().trim();
  const adminPassword = process.env.ADMIN_PASSWORD || "Admin@PlaySlot2026";
  const superEmail = (process.env.SUPER_ADMIN_EMAIL || "superadmin@playslot.in").toLowerCase().trim();
  const superPassword = process.env.SUPER_ADMIN_PASSWORD || "SuperAdmin@2026";

  const [adminHash, superHash] = await Promise.all([
    bcrypt.hash(adminPassword, 10),
    bcrypt.hash(superPassword, 10),
  ]);

  const adminUser = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      passwordHash: adminHash,
      roleId: venueAdminRole.id,
      roleName: "VENUE_ADMIN",
      status: "ACTIVE",
    },
    create: {
      name: "PlaySlot Admin",
      email: adminEmail,
      passwordHash: adminHash,
      roleId: venueAdminRole.id,
      roleName: "VENUE_ADMIN",
      status: "ACTIVE",
    },
  });

  // Clean up only the legacy default placeholder if primary owner email changed
  const legacyAdmins = await prisma.user.findMany({
    where: {
      roleName: "VENUE_ADMIN",
      email: "admin@playslot.in",
      NOT: { email: adminEmail },
    },
    select: { id: true },
  });
  if (legacyAdmins.length > 0) {
    const oldIds = legacyAdmins.map((a) => a.id);
    await prisma.venue.updateMany({
      where: { ownerId: { in: oldIds } },
      data: { ownerId: adminUser.id },
    });
    await prisma.recurringBooking.updateMany({
      where: { createdById: { in: oldIds } },
      data: { createdById: adminUser.id },
    });
    await prisma.auditLog.updateMany({
      where: { actorId: { in: oldIds } },
      data: { actorId: null },
    });
    await prisma.user.deleteMany({
      where: { id: { in: oldIds } },
    });
  }

  await prisma.user.upsert({
    where: { email: superEmail },
    update: {
      roleId: superAdminRole.id,
      roleName: "SUPER_ADMIN",
      status: "ACTIVE",
    },
    create: {
      name: "Platform Owner",
      email: superEmail,
      phone: "+919800000001",
      passwordHash: superHash,
      roleId: superAdminRole.id,
      roleName: "SUPER_ADMIN",
      status: "ACTIVE",
    },
  });

  const sportsCatalog = [
    {
      name: "Football",
      slug: "football",
      icon: "Goal",
      emoji: "⚽",
      description: "5v5, 7v7 & 11v11 astro-turf pitches",
      rules: "Non-marking turf studs or trainers only. No metal cleats.",
      defaultDurationMin: 60,
      sortOrder: 1,
    },
    {
      name: "Cricket",
      slug: "cricket",
      icon: "Trophy",
      emoji: "🏏",
      description: "Box cricket turfs, bowling nets & floodlit grounds",
      rules: "Soft tennis balls for box turf; full kit mandatory in leather-ball nets.",
      defaultDurationMin: 60,
      sortOrder: 2,
    },
    {
      name: "Basketball",
      slug: "basketball",
      icon: "CircleDot",
      emoji: "🏀",
      description: "Full & half indoor wooden or outdoor acrylic courts",
      rules: "Non-marking indoor basketball shoes required on wooden courts.",
      defaultDurationMin: 60,
      sortOrder: 3,
    },
    {
      name: "Volleyball",
      slug: "volleyball",
      icon: "Volleyball",
      emoji: "🏐",
      description: "Outdoor sand & cushioned synthetic indoor courts",
      rules: "Maximum 12 players per court booking.",
      defaultDurationMin: 60,
      sortOrder: 4,
    },
    {
      name: "Badminton",
      slug: "badminton",
      icon: "Feather",
      emoji: "🏸",
      description: "BWF-approved synthetic & sprung-wood courts",
      rules: "Non-marking badminton shoes strictly enforced.",
      defaultDurationMin: 60,
      sortOrder: 5,
    },
    {
      name: "Tennis",
      slug: "tennis",
      icon: "Target",
      emoji: "🎾",
      description: "Hard courts & clay courts with night lighting",
      rules: "Tennis shoes only.",
      defaultDurationMin: 60,
      sortOrder: 6,
    },
    {
      name: "Table Tennis",
      slug: "table-tennis",
      icon: "Disc",
      emoji: "🏓",
      description: "Tournament-grade indoor tables",
      rules: "Paddles and balls available at reception on rental.",
      defaultDurationMin: 30,
      sortOrder: 7,
    },
    {
      name: "Swimming",
      slug: "swimming",
      icon: "Waves",
      emoji: "🏊",
      description: "25m & 50m lap swimming lanes",
      rules: "Nylon swimwear & swimming cap mandatory. Shower before entry.",
      defaultDurationMin: 60,
      sortOrder: 8,
    },
  ];

  for (const s of sportsCatalog) {
    await prisma.sport.upsert({
      where: { slug: s.slug },
      update: {},
      create: s,
    });
  }

  console.log("Production bootstrap completed cleanly.");
}

main()
  .catch((e) => {
    console.error("Bootstrap error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
