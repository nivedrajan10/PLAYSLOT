"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Building2,
  CalendarDays,
  CheckCircle2,
  Coins,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Scale,
  Settings,
  ShieldAlert,
  TicketPercent,
  Trees,
  Trophy,
  Users,
  X,
  Zap,
} from "lucide-react";
import { useState } from "react";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const ICON_MAP = {
  dashboard: LayoutDashboard,
  approvals: CheckCircle2,
  sports: Trophy,
  users: Users,
  venues: Building2,
  freeGrounds: Trees,
  courts: Activity,
  bookings: CalendarDays,
  coupons: TicketPercent,
  enterprise: FileText,
  payouts: Coins,
  disputes: Scale,
  settings: Settings,
  audit: ShieldAlert,
};

export interface PortalNavItem {
  href: string;
  label: string;
  icon: keyof typeof ICON_MAP;
}

export function PortalShell({
  portalTitle,
  badgeText,
  userName,
  userEmail,
  navItems,
  loginHref,
  children,
}: {
  portalTitle: string;
  badgeText: string;
  userName: string;
  userEmail: string;
  navItems: PortalNavItem[];
  loginHref: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    toast.success("Signed out");
    router.push(loginHref);
    router.refresh();
  }

  return (
    <div className="min-h-screen flex bg-background">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col border-r border-border bg-card/60">
        <div className="flex h-16 items-center gap-2.5 px-5 border-b border-border">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Zap className="h-4 w-4 fill-current" />
          </span>
          <div>
            <p className="font-display text-base font-extrabold leading-none">
              Play<span className="text-primary">Slot</span>
            </p>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mt-0.5">
              {badgeText}
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3 overflow-y-auto" aria-label={portalTitle}>
          {navItems.map((item) => {
            const Icon = ICON_MAP[item.icon];
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-border p-4 space-y-3">
          <div className="text-xs">
            <p className="font-semibold truncate">{userName}</p>
            <p className="text-muted-foreground truncate">{userEmail}</p>
          </div>
          <div className="flex items-center justify-between gap-2">
            <Link
              href="/"
              className="text-xs font-medium text-primary hover:underline"
            >
              View Public Site
            </Link>
            <Button variant="ghost" size="sm" onClick={handleLogout}>
              <LogOut className="h-4 w-4" />
              Exit
            </Button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border bg-background/85 px-4 sm:px-6 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setMobileOpen(!mobileOpen)}
              aria-label="Toggle menu"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </Button>
            <h1 className="font-display text-lg font-bold truncate">
              {portalTitle}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button
              variant="outline"
              size="sm"
              className="lg:hidden"
              onClick={handleLogout}
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </header>

        {mobileOpen && (
          <div className="lg:hidden border-b border-border bg-card p-3 space-y-1">
            {navItems.map((item) => {
              const Icon = ICON_MAP[item.icon];
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium",
                    active
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-muted"
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
