"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  CalendarCheck,
  Compass,
  Heart,
  Home,
  LogOut,
  ShieldCheck,
  Trees,
  User as UserIcon,
  Zap,
} from "lucide-react";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export interface ShellUser {
  id: string;
  name: string;
  email: string;
  role: string;
  city?: string | null;
}

export function PublicShell({
  user,
  unreadNotifications = 0,
  children,
}: {
  user: ShellUser | null;
  unreadNotifications?: number;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    toast.success("Signed out");
    router.push("/");
    router.refresh();
  }

  const navLinks = [
    { href: "/", label: "Home", icon: Home },
    { href: "/explore", label: "Explore", icon: Compass },
    { href: "/free-grounds", label: "Free Grounds", icon: Trees },
    { href: "/bookings", label: "Bookings", icon: CalendarCheck },
    { href: "/favorites", label: "Saved", icon: Heart },
  ];

  const mobileNavLinks = [
    { href: "/", label: "Home", icon: Home },
    { href: "/explore", label: "Explore", icon: Compass },
    { href: "/free-grounds", label: "Free", icon: Trees },
    { href: "/bookings", label: "Bookings", icon: CalendarCheck },
  ];

  return (
    <div className="min-h-screen flex flex-col pb-20 md:pb-0">
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Link href="/" className="flex items-center gap-2 font-display text-xl font-extrabold tracking-tight">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
                <Zap className="h-5 w-5 fill-current" />
              </span>
              <span>
                Play<span className="text-primary">Slot</span>
              </span>
            </Link>

            <nav className="hidden md:flex items-center gap-1" aria-label="Primary navigation">
              {navLinks.map((item) => {
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                      active
                        ? "bg-primary/15 text-primary"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    )}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />

            {user ? (
              <div className="flex items-center gap-2">
                {user.role === "USER" && (
                  <Link
                    href="/notifications"
                    aria-label="Notifications"
                    className="relative inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-muted"
                  >
                    <Bell className="h-4 w-4" />
                    {unreadNotifications > 0 && (
                      <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
                        {unreadNotifications > 9 ? "9+" : unreadNotifications}
                      </span>
                    )}
                  </Link>
                )}

                {user.role === "VENUE_ADMIN" && (
                  <Button asChild size="sm" variant="outline">
                    <Link href="/admin/dashboard">Venue Portal</Link>
                  </Button>
                )}
                {user.role === "SUPER_ADMIN" && (
                  <Button asChild size="sm" variant="outline">
                    <Link href="/super-admin/dashboard">
                      <ShieldCheck className="h-4 w-4" />
                      Super Admin
                    </Link>
                  </Button>
                )}

                {user.role === "USER" ? (
                  <Link
                    href="/profile"
                    className="hidden sm:inline-block text-sm font-medium px-2 hover:text-primary transition-colors"
                    title="Account & Password Settings"
                  >
                    {user.name.split(" ")[0]}
                  </Link>
                ) : (
                  <span className="hidden sm:inline-block text-sm font-medium px-2">
                    {user.name.split(" ")[0]}
                  </span>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={handleLogout}
                  aria-label="Sign out"
                  title="Sign out"
                >
                  <LogOut className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Button asChild variant="ghost" size="sm">
                  <Link href="/login">Sign In</Link>
                </Button>
                <Button asChild size="sm">
                  <Link href="/signup">Join Free</Link>
                </Button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="hidden md:block border-t border-border/70 bg-card/50 py-8 mt-12">
        <div className="mx-auto max-w-7xl px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-primary" />
            <span className="font-semibold text-foreground">PlaySlot</span> — Real-time sports turf &amp; court reservations.
          </div>
          <div className="flex items-center gap-4">
            <Link href="/explore" className="hover:text-foreground">Explore Venues</Link>
            <Link href="/bookings" className="hover:text-foreground">My Bookings</Link>
            <Link href="/login" className="hover:text-foreground">Sign In</Link>
          </div>
        </div>
      </footer>

      {/* Mobile App-like Bottom Navigation */}
      <nav
        aria-label="Mobile bottom navigation"
        className="fixed bottom-0 inset-x-0 z-40 border-t border-border bg-background/95 backdrop-blur-md md:hidden"
      >
        <div className="grid grid-cols-5 h-16">
          {mobileNavLinks.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 text-[11px] font-medium",
                  active ? "text-primary" : "text-muted-foreground"
                )}
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
          <Link
            href={user ? "/notifications" : "/login"}
            className={cn(
              "flex flex-col items-center justify-center gap-1 text-[11px] font-medium",
              pathname === "/login" || pathname === "/notifications"
                ? "text-primary"
                : "text-muted-foreground"
            )}
          >
            {user ? <Bell className="h-5 w-5" /> : <UserIcon className="h-5 w-5" />}
            <span>{user ? "Alerts" : "Account"}</span>
          </Link>
        </div>
      </nav>
    </div>
  );
}
