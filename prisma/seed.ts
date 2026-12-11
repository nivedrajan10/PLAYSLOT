import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { localSlotToUtc, getLocalDateString } from "../src/lib/timezone";

const prisma = new PrismaClient();

function addDays(date: Date, days: number): Date {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

const DEFAULT_HOURS = JSON.stringify({
  "0": { open: "06:00", close: "23:00" },
  "1": { open: "06:00", close: "23:00" },
  "2": { open: "06:00", close: "23:00" },
  "3": { open: "06:00", close: "23:00" },
  "4": { open: "06:00", close: "23:00" },
  "5": { open: "06:00", close: "23:00" },
  "6": { open: "06:00", close: "23:00" },
});

async function main() {
  console.log("Seeding PlaySlot database...");

  // Clean in reverse dependency order for repeatable seeding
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
  const [userRole, venueAdminRole, superAdminRole] = await Promise.all([
    prisma.role.create({
      data: {
        name: "USER",
        description: "Player who searches, books, pays, and reviews venues",
        permissions: JSON.stringify(["venue:read", "booking:create", "booking:manage_own", "review:create"]),
      },
    }),
    prisma.role.create({
      data: {
        name: "VENUE_ADMIN",
        description: "Venue owner or enterprise sports complex manager",
        permissions: JSON.stringify(["venue:manage_own", "court:manage", "booking:manage_venue", "enterprise:manage"]),
      },
    }),
    prisma.role.create({
      data: {
        name: "SUPER_ADMIN",
        description: "Platform owner with global governance & analytics",
        permissions: JSON.stringify(["*"]),
      },
    }),
  ]);

  // 3. Users (1 Super Admin, 2 Active Venue Admins + 1 Pending Venue Admin, 5 Players)
  const [superHash, adminHash, userHash] = await Promise.all([
    bcrypt.hash("SuperAdmin@123", 10),
    bcrypt.hash("VenueAdmin@123", 10),
    bcrypt.hash("Player@123", 10),
  ]);

  const superAdmin = await prisma.user.create({
    data: {
      name: "Karan Mehta",
      email: "superadmin@playslot.in",
      phone: "+919800000001",
      passwordHash: superHash,
      roleId: superAdminRole.id,
      roleName: "SUPER_ADMIN",
      status: "ACTIVE",
      city: "Bengaluru",
    },
  });

  const admin1 = await prisma.user.create({
    data: {
      name: "Siddharth Rao",
      email: "admin1@playslot.in",
      phone: "+919800000011",
      passwordHash: adminHash,
      roleId: venueAdminRole.id,
      roleName: "VENUE_ADMIN",
      status: "ACTIVE",
      city: "Bengaluru",
    },
  });

  const admin2 = await prisma.user.create({
    data: {
      name: "Neha Kapoor",
      email: "admin2@playslot.in",
      phone: "+919800000012",
      passwordHash: adminHash,
      roleId: venueAdminRole.id,
      roleName: "VENUE_ADMIN",
      status: "ACTIVE",
      city: "Mumbai",
    },
  });

  const pendingAdmin = await prisma.user.create({
    data: {
      name: "Rajesh Verma",
      email: "pending.admin@playslot.in",
      phone: "+919800000013",
      passwordHash: adminHash,
      roleId: venueAdminRole.id,
      roleName: "VENUE_ADMIN",
      status: "PENDING_APPROVAL",
      city: "Delhi NCR",
    },
  });

  const playersData = [
    { name: "Arjun Sharma", email: "arjun@playslot.in", phone: "+919811111101", city: "Bengaluru" },
    { name: "Priya Nair", email: "priya@playslot.in", phone: "+919811111102", city: "Bengaluru" },
    { name: "Rohan Deshmukh", email: "rohan@playslot.in", phone: "+919811111103", city: "Mumbai" },
    { name: "Ananya Verma", email: "ananya@playslot.in", phone: "+919811111104", city: "Delhi NCR" },
    { name: "Vikram Malhotra", email: "vikram@playslot.in", phone: "+919811111105", city: "Delhi NCR" },
  ];

  const players = [];
  for (const p of playersData) {
    players.push(
      await prisma.user.create({
        data: {
          ...p,
          passwordHash: userHash,
          roleId: userRole.id,
          roleName: "USER",
          status: "ACTIVE",
        },
      })
    );
  }

  // 4. All 8 Sports
  const sportsCatalog = [
    {
      name: "Football",
      slug: "football",
      icon: "Goal",
      emoji: "⚽",
      description: "5v5, 7v7 & 11v11 FIFA-grade astro-turf pitches",
      rules: "Non-marking turf studs or trainers only. No metal cleats.",
      defaultDurationMin: 60,
      sortOrder: 1,
    },
    {
      name: "Cricket",
      slug: "cricket",
      icon: "Trophy",
      emoji: "🏏",
      description: "Box cricket turfs, bowling machine nets & floodlit grounds",
      rules: "Soft tennis balls for box turf; full kit mandatory in leather-ball nets.",
      defaultDurationMin: 60,
      sortOrder: 2,
    },
    {
      name: "Basketball",
      slug: "basketball",
      icon: "CircleDot",
      emoji: "🏀",
      description: "FIBA-dimension maple wooden & acrylic full/half courts",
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
      description: "BWF-approved Yonex synthetic & sprung-wood courts",
      rules: "Gum-sole / non-marking badminton shoes strictly enforced.",
      defaultDurationMin: 60,
      sortOrder: 5,
    },
    {
      name: "Tennis",
      slug: "tennis",
      icon: "Target",
      emoji: "🎾",
      description: "Cushioned hard courts & clay courts with night lighting",
      rules: "Tennis shoes only. Coaching requires prior management approval.",
      defaultDurationMin: 60,
      sortOrder: 6,
    },
    {
      name: "Table Tennis",
      slug: "table-tennis",
      icon: "Disc",
      emoji: "🏓",
      description: "ITTF-grade 25mm Stag/Butterfly tournament tables",
      rules: "Paddles and balls available at reception on rental.",
      defaultDurationMin: 30,
      sortOrder: 7,
    },
    {
      name: "Swimming",
      slug: "swimming",
      icon: "Waves",
      emoji: "🏊",
      description: "Temperature-controlled 25m & Olympic 50m lap lanes",
      rules: "Nylon swimwear & swimming cap mandatory. Shower before entry.",
      defaultDurationMin: 60,
      sortOrder: 8,
    },
  ];

  const sportsBySlug: Record<string, { id: string; name: string }> = {};
  for (const s of sportsCatalog) {
    const created = await prisma.sport.create({ data: s });
    sportsBySlug[s.slug] = created;
  }

  // 5. 10 Venues across 3 Cities (Bengaluru, Mumbai, Delhi NCR)
  const venuesSeed = [
    {
      ownerId: admin1.id,
      name: "Apex Turf Arena Indiranagar",
      slug: "apex-turf-arena-indiranagar",
      city: "Bengaluru",
      state: "Karnataka",
      pincode: "560038",
      address: "100 Feet Road, HAL 2nd Stage, Indiranagar, Bengaluru",
      latitude: 12.9784,
      longitude: 77.6408,
      phone: "+918041234501",
      email: "indiranagar@apexturf.in",
      description: "Premier rooftop FIFA-grade football turf and box cricket arena in the heart of Indiranagar with FIFA-certified floodlights and spectator dugout.",
      amenities: ["parking", "floodlights", "washroom", "equipment_rental", "cafe", "first_aid"],
      photos: [
        "https://images.unsplash.com/photo-1575361204480-aadea25e6e68?auto=format&fit=crop&w=1200&q=80",
        "https://images.unsplash.com/photo-1529900748604-07564a03e7a6?auto=format&fit=crop&w=1200&q=80",
      ],
      isIndoor: false,
      ratingAvg: 4.8,
      reviewCount: 2,
      gstin: "29AABCA1234F1Z5",
      courts: [
        { name: "Turf A - 5v5 Football", sport: "football", surface: "FIFA AstroTurf", duration: 60, price: 1400, capacity: 12, indoor: false },
        { name: "Turf B - 7v7 Football", sport: "football", surface: "FIFA AstroTurf", duration: 60, price: 2200, capacity: 16, indoor: false },
        { name: "Box Cricket Arena 1", sport: "cricket", surface: "High-Density Turf", duration: 60, price: 1500, capacity: 16, indoor: false },
      ],
    },
    {
      ownerId: admin1.id,
      name: "SmashZone Badminton & TT Hub",
      slug: "smashzone-badminton-tt-koramangala",
      city: "Bengaluru",
      state: "Karnataka",
      pincode: "560034",
      address: "4th Block, Near Sony Signal, Koramangala, Bengaluru",
      latitude: 12.9352,
      longitude: 77.6245,
      phone: "+918041234502",
      email: "play@smashzone.in",
      description: "Air-conditioned indoor BWF-grade badminton arena and pro table tennis studio with anti-glare LED lighting.",
      amenities: ["parking", "washroom", "equipment_rental", "locker", "first_aid"],
      photos: [
        "https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?auto=format&fit=crop&w=1200&q=80",
        "https://images.unsplash.com/photo-1612872087720-bb876e2e67d1?auto=format&fit=crop&w=1200&q=80",
      ],
      isIndoor: true,
      ratingAvg: 4.7,
      reviewCount: 1,
      gstin: "29AABCS5678G1Z2",
      courts: [
        { name: "Yonex Court 1", sport: "badminton", surface: "BWF Synthetic Mat", duration: 60, price: 650, capacity: 4, indoor: true },
        { name: "Yonex Court 2", sport: "badminton", surface: "Sprung Maple Wood", duration: 60, price: 750, capacity: 4, indoor: true },
        { name: "Pro TT Table 1", sport: "table-tennis", surface: "25mm ITTF Table", duration: 30, price: 250, capacity: 4, indoor: true },
      ],
    },
    {
      ownerId: admin1.id,
      name: "Whitefield Olympic Sports Complex",
      slug: "whitefield-olympic-sports-complex",
      city: "Bengaluru",
      state: "Karnataka",
      pincode: "560066",
      address: "ITPL Main Road, Brookefield, Whitefield, Bengaluru",
      latitude: 12.9698,
      longitude: 77.7499,
      phone: "+918041234503",
      email: "concierge@whitefieldsports.in",
      description: "Enterprise multi-sport campus featuring heated swimming lap lanes, FIBA basketball court, and floodlit tennis courts.",
      amenities: ["parking", "floodlights", "washroom", "locker", "cafe", "first_aid", "equipment_rental"],
      photos: [
        "https://images.unsplash.com/photo-1519315901367-f34ff9154487?auto=format&fit=crop&w=1200&q=80",
        "https://images.unsplash.com/photo-1546519638-68e109498ffc?auto=format&fit=crop&w=1200&q=80",
      ],
      isIndoor: false,
      ratingAvg: 4.9,
      reviewCount: 1,
      gstin: "29AABCW9012H1Z8",
      courts: [
        { name: "25m Heated Lap Pool", sport: "swimming", surface: "Ozone-Treated Pool", duration: 60, price: 450, capacity: 20, indoor: true },
        { name: "FIBA Maple Court A", sport: "basketball", surface: "Maple Hardwood", duration: 60, price: 1800, capacity: 12, indoor: true },
        { name: "Center Tennis Court", sport: "tennis", surface: "Cushioned Acrylic", duration: 60, price: 900, capacity: 4, indoor: false },
      ],
    },
    {
      ownerId: admin1.id,
      name: "HSR Hoops & Spike Park",
      slug: "hsr-hoops-spike-park",
      city: "Bengaluru",
      state: "Karnataka",
      pincode: "560102",
      address: "27th Main Road, Sector 1, HSR Layout, Bengaluru",
      latitude: 12.9121,
      longitude: 77.6446,
      phone: "+918041234504",
      email: "hello@hsrhoops.in",
      description: "High-energy outdoor basketball and volleyball club built for evening pick-up games and corporate leagues.",
      amenities: ["parking", "floodlights", "washroom", "cafe"],
      photos: [
        "https://images.unsplash.com/photo-1505666287802-931dc83948e9?auto=format&fit=crop&w=1200&q=80",
      ],
      isIndoor: false,
      ratingAvg: 4.5,
      reviewCount: 0,
      courts: [
        { name: "Streetball Full Court", sport: "basketball", surface: "Pro Acrylic", duration: 60, price: 1200, capacity: 12, indoor: false },
        { name: "Sand Volleyball Pit", sport: "volleyball", surface: "Silica Sand", duration: 60, price: 950, capacity: 12, indoor: false },
      ],
    },
    {
      ownerId: admin2.id,
      name: "Bandra Bay Turf & Nets",
      slug: "bandra-bay-turf-nets",
      city: "Mumbai",
      state: "Maharashtra",
      pincode: "400050",
      address: "Carter Road Promenade Lane, Bandra West, Mumbai",
      latitude: 19.0607,
      longitude: 72.8235,
      phone: "+912241234505",
      email: "bandra@bayturf.in",
      description: "Sea-breeze floodlit rooftop football turf and automated cricket bowling nets in Bandra West.",
      amenities: ["floodlights", "washroom", "equipment_rental", "cafe", "first_aid"],
      photos: [
        "https://images.unsplash.com/photo-1431324155629-1a6deb1dec8d?auto=format&fit=crop&w=1200&q=80",
      ],
      isIndoor: false,
      ratingAvg: 4.8,
      reviewCount: 1,
      gstin: "27AABCB1122K1Z1",
      courts: [
        { name: "Skyline Turf 5v5", sport: "football", surface: "FIFA 50mm Grass", duration: 60, price: 1800, capacity: 12, indoor: false },
        { name: "Cricket Net 1 (Speed Arm)", sport: "cricket", surface: "Coir Matting", duration: 60, price: 1100, capacity: 6, indoor: false },
      ],
    },
    {
      ownerId: admin2.id,
      name: "Powai Racquet & Swim Club",
      slug: "powai-racquet-swim-club",
      city: "Mumbai",
      state: "Maharashtra",
      pincode: "400076",
      address: "Hiranandani Gardens, Powai, Mumbai",
      latitude: 19.1197,
      longitude: 72.9051,
      phone: "+912241234506",
      email: "club@powairacquet.in",
      description: "Lakeside sports complex with championship tennis courts, indoor badminton, and Olympic-length swimming pool.",
      amenities: ["parking", "floodlights", "washroom", "locker", "cafe", "equipment_rental"],
      photos: [
        "https://images.unsplash.com/photo-1595435934249-5df7ed86e1c0?auto=format&fit=crop&w=1200&q=80",
      ],
      isIndoor: false,
      ratingAvg: 4.7,
      reviewCount: 0,
      gstin: "27AABCP3344L1Z9",
      courts: [
        { name: "Hard Court Alpha", sport: "tennis", surface: "DecoTurf Acrylic", duration: 60, price: 1000, capacity: 4, indoor: false },
        { name: "Badminton Hall B1", sport: "badminton", surface: "Synthetic Cushion", duration: 60, price: 700, capacity: 4, indoor: true },
        { name: "50m Olympic Pool", sport: "swimming", surface: "Tiled Lap Pool", duration: 60, price: 500, capacity: 25, indoor: false },
      ],
    },
    {
      ownerId: admin2.id,
      name: "Lower Parel Indoor Arena",
      slug: "lower-parel-indoor-arena",
      city: "Mumbai",
      state: "Maharashtra",
      pincode: "400013",
      address: "Kamala Mills Compound, Lower Parel, Mumbai",
      latitude: 19.0048,
      longitude: 72.8273,
      phone: "+912241234507",
      email: "arena@lowerparel.in",
      description: "Climate-controlled corporate sports lounge in Lower Parel for basketball, volleyball, and table tennis.",
      amenities: ["parking", "washroom", "locker", "equipment_rental", "cafe"],
      photos: [
        "https://images.unsplash.com/photo-1574629810360-7efbbe195018?auto=format&fit=crop&w=1200&q=80",
      ],
      isIndoor: true,
      ratingAvg: 4.6,
      reviewCount: 0,
      courts: [
        { name: "Indoor Hoops Pro", sport: "basketball", surface: "Teak Hardwood", duration: 60, price: 2100, capacity: 12, indoor: true },
        { name: "Indoor Volley Court", sport: "volleyball", surface: "Taraflex Vinyl", duration: 60, price: 1400, capacity: 12, indoor: true },
        { name: "Butterfly TT Bay", sport: "table-tennis", surface: "Tournament Table", duration: 30, price: 300, capacity: 4, indoor: true },
      ],
    },
    {
      ownerId: admin2.id,
      name: "Gurugram CyberTurf Park",
      slug: "gurugram-cyberturf-park",
      city: "Delhi NCR",
      state: "Haryana",
      pincode: "122002",
      address: "DLF Phase 3, Cyber City Link Road, Gurugram, Delhi NCR",
      latitude: 28.495,
      longitude: 77.0895,
      phone: "+911244123408",
      email: "play@cyberturf.in",
      description: "Massive floodlit football and box cricket hub right beside Cyber City for after-work corporate tournaments.",
      amenities: ["parking", "floodlights", "washroom", "equipment_rental", "cafe", "first_aid"],
      photos: [
        "https://images.unsplash.com/photo-1556056504-5c7696c4c28d?auto=format&fit=crop&w=1200&q=80",
      ],
      isIndoor: false,
      ratingAvg: 4.8,
      reviewCount: 1,
      gstin: "06AABCG7788M1Z4",
      courts: [
        { name: "Cyber 7v7 Pitch", sport: "football", surface: "FIFA Pro Turf", duration: 60, price: 2400, capacity: 16, indoor: false },
        { name: "Corporate Box Cricket", sport: "cricket", surface: "AstroTurf", duration: 90, price: 2600, capacity: 18, indoor: false },
      ],
    },
    {
      ownerId: admin2.id,
      name: "Siri Fort Ace & Splash Center",
      slug: "siri-fort-ace-splash",
      city: "Delhi NCR",
      state: "Delhi",
      pincode: "110049",
      address: "August Kranti Marg, Siri Fort Institutional Area, New Delhi",
      latitude: 28.5535,
      longitude: 77.2167,
      phone: "+911141234509",
      email: "desk@sirifortplay.in",
      description: "South Delhi's premier racquet, clay tennis, and indoor badminton center with professional coaches on call.",
      amenities: ["parking", "floodlights", "washroom", "locker", "first_aid"],
      photos: [
        "https://images.unsplash.com/photo-1554068865-24cecd4e34b8?auto=format&fit=crop&w=1200&q=80",
      ],
      isIndoor: false,
      ratingAvg: 4.6,
      reviewCount: 0,
      courts: [
        { name: "Clay Tennis Court 1", sport: "tennis", surface: "European Red Clay", duration: 60, price: 1100, capacity: 4, indoor: false },
        { name: "Badminton Arena S1", sport: "badminton", surface: "Wooden Sprung", duration: 60, price: 600, capacity: 4, indoor: true },
        { name: "Heated Indoor Pool", sport: "swimming", surface: "25m Lap Pool", duration: 60, price: 400, capacity: 18, indoor: true },
      ],
    },
    {
      ownerId: admin1.id,
      name: "Noida Sector 62 Multi-Sport Dome",
      slug: "noida-sector-62-multisport-dome",
      city: "Delhi NCR",
      state: "Uttar Pradesh",
      pincode: "201309",
      address: "Institutional Area, Sector 62, Noida, Delhi NCR",
      latitude: 28.6279,
      longitude: 77.3649,
      phone: "+911204123410",
      email: "dome@noidaplay.in",
      description: "All-weather covered dome housing indoor cricket nets, volleyball courts, basketball, and table tennis.",
      amenities: ["parking", "floodlights", "washroom", "equipment_rental", "locker"],
      photos: [
        "https://images.unsplash.com/photo-1574629810360-7efbbe195018?auto=format&fit=crop&w=1200&q=80",
      ],
      isIndoor: true,
      ratingAvg: 4.5,
      reviewCount: 0,
      courts: [
        { name: "Dome Volleyball Court", sport: "volleyball", surface: "Cushioned PU", duration: 60, price: 1100, capacity: 12, indoor: true },
        { name: "Dome Cricket Net A", sport: "cricket", surface: "Practice Turf", duration: 60, price: 900, capacity: 8, indoor: true },
        { name: "Dome TT Arena", sport: "table-tennis", surface: "Stag Americas", duration: 30, price: 220, capacity: 4, indoor: true },
      ],
    },
  ];

  const createdVenues: { id: string; slug: string; name: string; courts: { id: string; basePriceInr: number; slotDurationMin: number; sportId: string }[] }[] = [];

  for (const v of venuesSeed) {
    const venue = await prisma.venue.create({
      data: {
        ownerId: v.ownerId,
        name: v.name,
        slug: v.slug,
        description: v.description,
        address: v.address,
        city: v.city,
        state: v.state,
        pincode: v.pincode,
        latitude: v.latitude,
        longitude: v.longitude,
        timezone: "Asia/Kolkata",
        phone: v.phone,
        email: v.email,
        photos: JSON.stringify(v.photos),
        amenities: JSON.stringify(v.amenities),
        rules: "Arrive 10 minutes prior to slot time. Proper sports footwear mandatory.",
        cancellationPolicy: "FREE_BEFORE_4H",
        openingHours: DEFAULT_HOURS,
        holidays: JSON.stringify([]),
        isIndoor: v.isIndoor,
        status: "APPROVED",
        ratingAvg: v.ratingAvg,
        reviewCount: v.reviewCount,
        gstin: v.gstin ?? null,
      },
    });

    const createdCourts = [];
    for (const c of v.courts) {
      const court = await prisma.court.create({
        data: {
          venueId: venue.id,
          sportId: sportsBySlug[c.sport].id,
          name: c.name,
          surfaceType: c.surface,
          slotDurationMin: c.duration,
          basePriceInr: c.price,
          capacity: c.capacity,
          isIndoor: c.indoor,
          isActive: true,
        },
      });

      // Add Peak evening (6PM-10PM) + Off-peak afternoon (12PM-4PM) + Weekend rules
      await prisma.pricingRule.createMany({
        data: [
          {
            courtId: court.id,
            name: "Prime Evening Floodlight Peak",
            ruleType: "PEAK",
            daysOfWeek: JSON.stringify([0, 1, 2, 3, 4, 5, 6]),
            startMinute: 18 * 60,
            endMinute: 22 * 60,
            multiplier: 1.25,
            priority: 20,
          },
          {
            courtId: court.id,
            name: "Afternoon Off-Peak Saver",
            ruleType: "OFF_PEAK",
            daysOfWeek: JSON.stringify([1, 2, 3, 4, 5]),
            startMinute: 12 * 60,
            endMinute: 16 * 60,
            multiplier: 0.8,
            priority: 10,
          },
          {
            courtId: court.id,
            name: "Weekend Morning Rush",
            ruleType: "WEEKEND",
            daysOfWeek: JSON.stringify([0, 6]),
            startMinute: 7 * 60,
            endMinute: 11 * 60,
            multiplier: 1.15,
            priority: 15,
          },
        ],
      });

      createdCourts.push(court);
    }

    createdVenues.push({ id: venue.id, slug: venue.slug, name: venue.name, courts: createdCourts });
  }

  // Add a pending venue for Super Admin approvals demo
  await prisma.venue.create({
    data: {
      ownerId: admin1.id,
      name: "Jayanagar Heritage Courts (Pending)",
      slug: "jayanagar-heritage-courts",
      description: "Newly constructed 4-court badminton & tennis annex awaiting verification.",
      address: "3rd Block, Jayanagar, Bengaluru",
      city: "Bengaluru",
      state: "Karnataka",
      pincode: "560011",
      latitude: 12.9299,
      longitude: 77.5838,
      phone: "+918041234599",
      photos: JSON.stringify([
        "https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?auto=format&fit=crop&w=1200&q=80",
      ]),
      amenities: JSON.stringify(["parking", "washroom"]),
      openingHours: DEFAULT_HOURS,
      status: "PENDING",
    },
  });

  // 6. Coupons
  const now = new Date();
  const globalCoupon = await prisma.coupon.create({
    data: {
      venueId: null,
      code: "PLAY20",
      title: "20% Off First Match (Up to ₹300)",
      discountType: "PERCENT",
      discountValue: 20,
      minOrderInr: 500,
      maxDiscountInr: 300,
      validFrom: addDays(now, -10),
      validTo: addDays(now, 90),
      usageLimit: 500,
      usedCount: 12,
      isActive: true,
    },
  });

  await prisma.coupon.create({
    data: {
      venueId: createdVenues[0].id,
      code: "APEX150",
      title: "Flat ₹150 Off Apex Turf Indiranagar",
      discountType: "FLAT",
      discountValue: 150,
      minOrderInr: 1000,
      validFrom: addDays(now, -5),
      validTo: addDays(now, 60),
      usageLimit: 200,
      usedCount: 4,
      isActive: true,
    },
  });

  // 7. Blocked Slot (Maintenance tomorrow 14:00-15:00 on Venue 0 Court 0)
  const tomorrowStr = getLocalDateString(addDays(now, 1), "Asia/Kolkata");
  const todayStr = getLocalDateString(now, "Asia/Kolkata");
  const pastStr = getLocalDateString(addDays(now, -3), "Asia/Kolkata");

  await prisma.blockedSlot.create({
    data: {
      courtId: createdVenues[0].courts[0].id,
      slotDate: tomorrowStr,
      startMinute: 14 * 60,
      endMinute: 15 * 60,
      reason: "Turf brushing & infill maintenance",
      createdById: admin1.id,
    },
  });

  // 8. Sample Bookings (Confirmed upcoming, Completed past, Cancelled)
  const v0c0 = createdVenues[0].courts[0];
  const v1c0 = createdVenues[1].courts[0];
  const v4c0 = createdVenues[4].courts[0];

  const upcomingBooking = await prisma.booking.create({
    data: {
      bookingCode: "PS-2026-1001",
      userId: players[0].id,
      venueId: createdVenues[0].id,
      status: "CONFIRMED",
      subtotalInr: 1750,
      discountInr: 300,
      gstInr: 261,
      platformFeeInr: 145,
      totalInr: 1711,
      couponId: globalCoupon.id,
      qrToken: "qr_ps_2026_1001_demo",
      invoiceNumber: "INV-PS-2026-1001",
      slots: {
        create: {
          courtId: v0c0.id,
          slotDate: tomorrowStr,
          startMinute: 19 * 60,
          endMinute: 20 * 60,
          startTimeUtc: localSlotToUtc(tomorrowStr, 19 * 60, "Asia/Kolkata"),
          endTimeUtc: localSlotToUtc(tomorrowStr, 20 * 60, "Asia/Kolkata"),
          priceInr: 1750,
          activeSlotKey: `${v0c0.id}:${tomorrowStr}:${19 * 60}`,
        },
      },
      payments: {
        create: {
          provider: "MOCK_RAZORPAY",
          providerOrderId: "order_demo_1001",
          providerPaymentId: "pay_demo_1001",
          amountInr: 1711,
          status: "CAPTURED",
        },
      },
    },
  });

  await prisma.splitInvite.create({
    data: {
      bookingId: upcomingBooking.id,
      token: "split-demo-1001",
      totalShares: 4,
      shareAmount: Math.round((1711 / 4) * 100) / 100,
      paidShares: 2,
      participants: JSON.stringify([
        { name: "Arjun Sharma", email: "arjun@playslot.in", paid: true, paidAt: now.toISOString() },
        { name: "Priya Nair", email: "priya@playslot.in", paid: true, paidAt: now.toISOString() },
      ]),
    },
  });

  const completedBooking1 = await prisma.booking.create({
    data: {
      bookingCode: "PS-2026-1002",
      userId: players[0].id,
      venueId: createdVenues[0].id,
      status: "COMPLETED",
      subtotalInr: 1400,
      discountInr: 0,
      gstInr: 252,
      platformFeeInr: 140,
      totalInr: 1652,
      qrToken: "qr_ps_2026_1002_demo",
      invoiceNumber: "INV-PS-2026-1002",
      slots: {
        create: {
          courtId: v0c0.id,
          slotDate: pastStr,
          startMinute: 17 * 60,
          endMinute: 18 * 60,
          startTimeUtc: localSlotToUtc(pastStr, 17 * 60, "Asia/Kolkata"),
          endTimeUtc: localSlotToUtc(pastStr, 18 * 60, "Asia/Kolkata"),
          priceInr: 1400,
          activeSlotKey: `${v0c0.id}:${pastStr}:${17 * 60}`,
        },
      },
      payments: {
        create: {
          provider: "MOCK_RAZORPAY",
          providerOrderId: "order_demo_1002",
          providerPaymentId: "pay_demo_1002",
          amountInr: 1652,
          status: "CAPTURED",
        },
      },
    },
  });

  const completedBooking2 = await prisma.booking.create({
    data: {
      bookingCode: "PS-2026-1003",
      userId: players[1].id,
      venueId: createdVenues[1].id,
      status: "COMPLETED",
      subtotalInr: 650,
      discountInr: 0,
      gstInr: 117,
      platformFeeInr: 65,
      totalInr: 767,
      qrToken: "qr_ps_2026_1003_demo",
      invoiceNumber: "INV-PS-2026-1003",
      slots: {
        create: {
          courtId: v1c0.id,
          slotDate: pastStr,
          startMinute: 18 * 60,
          endMinute: 19 * 60,
          startTimeUtc: localSlotToUtc(pastStr, 18 * 60, "Asia/Kolkata"),
          endTimeUtc: localSlotToUtc(pastStr, 19 * 60, "Asia/Kolkata"),
          priceInr: 650,
          activeSlotKey: `${v1c0.id}:${pastStr}:${18 * 60}`,
        },
      },
      payments: {
        create: {
          provider: "MOCK_RAZORPAY",
          providerOrderId: "order_demo_1003",
          providerPaymentId: "pay_demo_1003",
          amountInr: 767,
          status: "CAPTURED",
        },
      },
    },
  });

  const cancelledBooking = await prisma.booking.create({
    data: {
      bookingCode: "PS-2026-1004",
      userId: players[2].id,
      venueId: createdVenues[4].id,
      status: "CANCELLED",
      subtotalInr: 1800,
      discountInr: 0,
      gstInr: 324,
      platformFeeInr: 180,
      totalInr: 2124,
      qrToken: "qr_ps_2026_1004_demo",
      cancellationReason: "Rain forecast — cancelled by player",
      cancelledAt: addDays(now, -1),
      slots: {
        create: {
          courtId: v4c0.id,
          slotDate: todayStr,
          startMinute: 20 * 60,
          endMinute: 21 * 60,
          startTimeUtc: localSlotToUtc(todayStr, 20 * 60, "Asia/Kolkata"),
          endTimeUtc: localSlotToUtc(todayStr, 21 * 60, "Asia/Kolkata"),
          priceInr: 1800,
          activeSlotKey: null, // Released back to available inventory!
        },
      },
    },
  });

  const cancelledPayment = await prisma.payment.create({
    data: {
      bookingId: cancelledBooking.id,
      provider: "MOCK_RAZORPAY",
      providerOrderId: "order_demo_1004",
      providerPaymentId: "pay_demo_1004",
      amountInr: 2124,
      status: "REFUNDED",
    },
  });

  await prisma.refund.create({
    data: {
      bookingId: cancelledBooking.id,
      paymentId: cancelledPayment.id,
      amountInr: 2124,
      reason: "Free cancellation before 4h cutoff",
      providerRefundId: "rfnd_demo_1004",
      status: "PROCESSED",
    },
  });

  // 9. Reviews & Favorites
  await prisma.review.createMany({
    data: [
      {
        userId: players[0].id,
        venueId: createdVenues[0].id,
        bookingId: completedBooking1.id,
        rating: 5,
        comment: "Crisp FIFA turf, bright floodlights, and super smooth QR check-in!",
      },
      {
        userId: players[1].id,
        venueId: createdVenues[1].id,
        bookingId: completedBooking2.id,
        rating: 5,
        comment: "Best indoor badminton courts in Koramangala. Great grip and AC.",
      },
    ],
  });

  await prisma.favorite.createMany({
    data: [
      { userId: players[0].id, venueId: createdVenues[0].id },
      { userId: players[0].id, venueId: createdVenues[2].id },
      { userId: players[1].id, venueId: createdVenues[1].id },
    ],
  });

  // 10. Corporate Account & Recurring Booking
  const corp = await prisma.corporateAccount.create({
    data: {
      venueId: createdVenues[0].id,
      companyName: "Razorscale Technologies Pvt Ltd",
      gstin: "29AABCR4455N1Z3",
      contactName: "Meera Krishnan",
      contactEmail: "sports@razorscale.io",
      contactPhone: "+919845001122",
      creditLimit: 150000,
      discountPct: 12,
    },
  });

  await prisma.recurringBooking.create({
    data: {
      venueId: createdVenues[0].id,
      courtId: createdVenues[0].courts[1].id,
      createdById: admin1.id,
      corporateAccountId: corp.id,
      title: "Razorscale Saturday Football League",
      dayOfWeek: 6,
      startMinute: 18 * 60,
      endMinute: 20 * 60,
      startDate: todayStr,
      endDate: getLocalDateString(addDays(now, 84), "Asia/Kolkata"),
      status: "ACTIVE",
    },
  });

  // 11. Notifications, Dispute & Audit Logs
  await prisma.notification.createMany({
    data: [
      {
        userId: players[0].id,
        type: "BOOKING_CONFIRMED",
        title: "Booking Confirmed: PS-2026-1001",
        message: "Your 7:00 PM slot at Apex Turf Arena Indiranagar is confirmed.",
        link: "/bookings",
      },
      {
        userId: superAdmin.id,
        type: "APPROVAL",
        title: "Pending Approvals",
        message: "1 Venue Admin and 1 Venue are awaiting your review.",
        link: "/super-admin/approvals",
      },
    ],
  });

  await prisma.disputeReport.create({
    data: {
      bookingId: completedBooking1.id,
      reporterId: players[0].id,
      reason: "Equipment rental charge discrepancy",
      description: "Paid extra at desk for bib set; requesting platform review.",
      status: "OPEN",
    },
  });

  await prisma.auditLog.createMany({
    data: [
      {
        actorId: superAdmin.id,
        actorRole: "SUPER_ADMIN",
        action: "SEED_INITIALIZED",
        entityType: "System",
        entityId: "default",
        metadata: JSON.stringify({ cities: 3, venues: 10, sports: 8 }),
      },
      {
        actorId: pendingAdmin.id,
        actorRole: "VENUE_ADMIN",
        action: "USER_SIGNUP",
        entityType: "User",
        entityId: pendingAdmin.id,
        metadata: JSON.stringify({ status: "PENDING_APPROVAL" }),
      },
    ],
  });

  console.log("Seed completed successfully!");
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
