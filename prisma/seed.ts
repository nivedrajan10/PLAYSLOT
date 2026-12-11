import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("Initializing clean PlaySlot database (no pre-uploaded centers)...");

  // Clean in reverse dependency order
  await prisma.auditLog.deleteMany();
  await prisma.disputeReport.deleteMany();
  await prisma.emailLog.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.favorite.deleteMany();
  await prisma.review.deleteMany();
  await prisma.splitInvite.deleteMany();
  await prisma.refund.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.bookingSlot.deleteMany();
  await prisma.booking.deleteMany();
  await prisma.recurringBooking.deleteMany();
  await prisma.corporateAccount.deleteMany();
  await prisma.slotLock.deleteMany();
  await prisma.blockedSlot.deleteMany();
  await prisma.pricingRule.deleteMany();
  await prisma.coupon.deleteMany();
  await prisma.court.deleteMany();
  await prisma.venue.deleteMany();
  await prisma.sport.deleteMany();
  await prisma.otpCode.deleteMany();
  await prisma.user.deleteMany();
  await prisma.role.deleteMany();
  await prisma.platformSetting.deleteMany();

  // 1. Platform Settings
  await prisma.platformSetting.create({
    data: {
      id: "default",
      commissionPercent: 10,
      gstPercent: 18,
      slotLockMinutes: 8,
      supportEmail: "support@playslot.in",
    },
  });

  // 2. Roles
  const [, venueAdminRole, superAdminRole] = await Promise.all([
    prisma.role.create({
      data: {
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
    prisma.role.create({
      data: {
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
    prisma.role.create({
      data: {
        name: "SUPER_ADMIN",
        description: "Platform governance & sports catalog administrator",
        permissions: JSON.stringify(["*"]),
      },
    }),
  ]);

  // 3. Sole Admin Account + Super Admin (credentials configurable via env)
  const adminEmail = (process.env.ADMIN_EMAIL || "admin@playslot.in").toLowerCase().trim();
  const adminPassword = process.env.ADMIN_PASSWORD || "Admin@PlaySlot2026";
  const superEmail = (process.env.SUPER_ADMIN_EMAIL || "superadmin@playslot.in").toLowerCase().trim();
  const superPassword = process.env.SUPER_ADMIN_PASSWORD || "SuperAdmin@2026";

  const [adminHash, superHash] = await Promise.all([
    bcrypt.hash(adminPassword, 10),
    bcrypt.hash(superPassword, 10),
  ]);

  await prisma.user.create({
    data: {
      name: "PlaySlot Admin",
      email: adminEmail,
      phone: "+919800000010",
      passwordHash: adminHash,
      roleId: venueAdminRole.id,
      roleName: "VENUE_ADMIN",
      status: "ACTIVE",
    },
  });

  await prisma.user.create({
    data: {
      name: "Platform Owner",
      email: superEmail,
      phone: "+919800000001",
      passwordHash: superHash,
      roleId: superAdminRole.id,
      roleName: "SUPER_ADMIN",
      status: "ACTIVE",
    },
  });

  // 4. Supported Sports Catalog (no pre-uploaded centers/venues)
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
    await prisma.sport.create({ data: s });
  }

  console.log("Clean seed completed: 0 pre-uploaded centers, 8 sports, and sole Admin ready.");
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
