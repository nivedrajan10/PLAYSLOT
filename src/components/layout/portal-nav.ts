import type { PortalNavItem } from "@/components/layout/portal-shell";

export const ADMIN_NAV: PortalNavItem[] = [
  { href: "/admin/dashboard", label: "Dashboard", icon: "dashboard" },
  { href: "/admin/venues", label: "My Venues", icon: "venues" },
  { href: "/admin/free-grounds", label: "Free Grounds", icon: "freeGrounds" },
  { href: "/admin/courts", label: "Courts & Pricing", icon: "courts" },
  { href: "/admin/bookings", label: "Bookings Calendar", icon: "bookings" },
  { href: "/admin/coupons", label: "Coupons & Offers", icon: "coupons" },
  { href: "/admin/enterprise", label: "Corporate & Recurring", icon: "enterprise" },
  { href: "/admin/payouts", label: "Earnings & Payouts", icon: "payouts" },
  { href: "/admin/team", label: "Admin Access", icon: "users" },
];

export const SUPER_ADMIN_NAV: PortalNavItem[] = [
  { href: "/super-admin/dashboard", label: "Overview & Analytics", icon: "dashboard" },
  { href: "/super-admin/approvals", label: "Approvals Queue", icon: "approvals" },
  { href: "/super-admin/sports", label: "Sports Catalog", icon: "sports" },
  { href: "/super-admin/users", label: "Users & Roles", icon: "users" },
  { href: "/super-admin/venues", label: "All Venues", icon: "venues" },
  { href: "/super-admin/disputes", label: "Disputes & Refunds", icon: "disputes" },
  { href: "/super-admin/settings", label: "Commission & Rules", icon: "settings" },
  { href: "/super-admin/audit-logs", label: "Audit Logs", icon: "audit" },
];
