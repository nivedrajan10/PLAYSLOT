# PlaySlot — Real-Time Sports Turf & Court Booking Platform

PlaySlot is a mobile-first, installable PWA for discovering sports venues, checking live court/turf availability, atomically locking time slots to prevent double-bookings, paying via Razorpay (with built-in test mode simulator), and managing multi-venue & enterprise bookings across three strictly isolated role portals.

---

## Tech Stack

- **Frontend:** Next.js 15 (App Router), TypeScript, Tailwind CSS, Radix/shadcn-style primitives, Framer Motion, `next-themes`, Recharts, Leaflet + OpenStreetMap
- **Backend:** Next.js Route Handlers, Prisma ORM, Zod validation
- **Database:** SQLite (`prisma/dev.db`) for zero-setup local dev (schema designed for 1-line switch to PostgreSQL)
- **Auth & Security:** HTTP-only signed JWT (`jose`), `bcryptjs` password hashing, strict 3-portal RBAC (`USER`, `VENUE_ADMIN`, `SUPER_ADMIN`), sliding-window rate limiting, CSRF Origin checks, validated image uploads
- **Payments:** `PaymentProvider` abstraction (`RazorpayPaymentProvider` + deterministic `MockRazorpayProvider` fallback)
- **Notifications:** `EmailProvider` (`Resend` / `Nodemailer` SMTP / in-app `EmailLog` preview) + in-app Notification center + 1-hour pre-game reminder sweep
- **Testing:** Vitest (unit & concurrency race-condition tests) + Playwright (E2E across all 3 roles)

---

## Quick Setup

```bash
cd playslot
cp .env.example .env
npm install
npx prisma generate
npx prisma db push
npm run db:seed
npm run dev
```

Open `http://localhost:3000`.

### Switching to PostgreSQL
1. Set `DATABASE_URL="postgresql://user:pass@localhost:5432/playslot"` in `.env`.
2. Change `provider = "postgresql"` in `prisma/schema.prisma`.
3. Run `npx prisma migrate dev --name init` and `npm run db:seed`.

---

## Environment Variables (`.env.example`)

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | Yes | SQLite (`file:./dev.db`) or PostgreSQL connection string |
| `JWT_SECRET` | Yes | 32+ char HS256 signing secret for HTTP-only session cookies |
| `APP_URL` | Yes | Base URL (`http://localhost:3000`) for CSRF & OAuth callbacks |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Optional | Enables real Google OAuth; uses built-in dev Google simulation when unset |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | Optional | Enables Razorpay Test Mode Checkout; uses built-in local test payment simulator when unset |
| `RESEND_API_KEY` or `SMTP_HOST`/`SMTP_USER`/`SMTP_PASS` | Optional | Sends live emails; records dispatched emails in `EmailLog` when unset |

---

## Scripts

- `npm run dev` — Start Next.js development server
- `npm run build` — Production build
- `npm run typecheck` — Run TypeScript type checking (`tsc --noEmit`)
- `npm run lint` — Run ESLint
- `npm run db:push` / `npm run db:seed` — Push Prisma schema & seed demo data
- `npm test` — Run Vitest unit & concurrency tests
- `npm run test:e2e` — Run Playwright E2E test suite

---

## Admin & Platform Credentials

Admin registration is disabled in the UI/API so only the authorized administrator can sign in and publish sports centers. Credentials are configured in `.env` (`ADMIN_EMAIL`, `ADMIN_PASSWORD`, `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD`) and seeded by `npm run db:seed`:

| Role | Login Portal URL | Default Email | Default Password |
|---|---|---|---|
| **Admin (Sports Centers)** | `/admin/login` | `admin@playslot.in` | `Admin@PlaySlot2026` |
| **Super Admin (Platform)** | `/super-admin/login` | `superadmin@playslot.in` | `SuperAdmin@2026` |
| **Player** | `/login` / `/signup` | Self-register at `/signup` or Phone OTP | — |

The database starts with **0 pre-uploaded sports centers** and **8 supported sports**; centers added by the Admin are published immediately for players to search by place, check availability by date/time, and book slots.

---

## Folder Structure

```text
playslot/
├── prisma/
│   ├── schema.prisma          # Normalized data model + unique slot locking constraints
│   └── seed.ts                # 3 cities, 10 venues, 8 sports, sample bookings & users
├── public/
│   ├── manifest.webmanifest   # Installable PWA manifest
│   ├── sw.js                  # Service worker shell caching
│   └── uploads/               # Uploaded venue photos
├── src/
│   ├── middleware.ts          # Edge RBAC portal isolation
│   ├── app/
│   │   ├── (public)/          # Home, Explore + Map, Venue Detail + Live Grid, Checkout, Bookings, Split Invite, Favorites, Notifications, Login/Signup
│   │   ├── admin/             # Venue Admin portal (Dashboard, Venues, Courts & Pricing, Bookings, Coupons, Corporate/Recurring/GST, Payouts)
│   │   ├── super-admin/       # Super Admin portal (Dashboard, Approvals, Dynamic Sports, Users, Venues, Disputes, Commission Settings, Audit Logs)
│   │   └── api/               # Typed REST Route Handlers
│   ├── components/            # UI primitives, Leaflet map, Recharts analytics, Live slot booking client
│   └── lib/                   # Prisma client, JWT/RBAC/CSRF/RateLimit, PaymentProvider, SlotEngine, Timezone, Mailer
└── tests/
    ├── unit/playslot.test.ts  # Pricing, timezone, JWT, parallel double-booking concurrency test
    └── e2e/playslot.spec.ts   # End-to-end Playwright flows
```

---

## API Reference

- **Auth:** `POST /api/auth/login`, `POST /api/auth/signup`, `POST /api/auth/otp`, `POST /api/auth/google`, `POST /api/auth/logout`, `GET /api/auth/me`
- **Public Discovery & Slots:** `GET /api/sports`, `GET /api/venues`, `GET /api/venues/[slug]`, `GET /api/slots/availability`
- **Atomic Locking & Checkout:** `POST/GET/DELETE /api/slots/lock`, `POST /api/coupons/validate`, `POST /api/payments/create-order`, `POST /api/payments/verify`
- **Player Bookings & Social:** `GET /api/bookings`, `POST /api/bookings/[id]/cancel`, `POST /api/bookings/[id]/reschedule`, `POST /api/bookings/[id]/split`, `GET/POST /api/split/[token]`, `POST /api/reviews`, `GET/POST /api/favorites`, `GET/POST /api/notifications`
- **Venue Admin (`/api/admin/*`):** `GET/POST/PATCH /api/admin/venues`, `GET/POST/PATCH /api/admin/courts`, `POST/DELETE /api/admin/pricing-rules`, `POST/DELETE /api/admin/blocked-slots`, `GET/PATCH /api/admin/bookings`, `GET/POST/PATCH /api/admin/coupons`, `GET/POST /api/admin/enterprise`, `GET /api/admin/payouts`, `POST /api/uploads`
- **Super Admin (`/api/super-admin/*`):** `GET/POST /api/super-admin/approvals`, `GET/POST/PATCH /api/super-admin/sports`, `GET/PATCH /api/super-admin/users`, `GET/PATCH /api/super-admin/venues`, `GET/PATCH /api/super-admin/disputes`, `GET/PATCH /api/super-admin/settings`, `GET /api/super-admin/audit-logs`
