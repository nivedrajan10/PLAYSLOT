"use client";

import Link from "next/link";
import { ShieldAlert, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function VenueAdminSignupRestrictedPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-background">
      <Link href="/" className="mb-6 flex items-center gap-2 font-display text-2xl font-extrabold">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <Zap className="h-5 w-5 fill-current" />
        </span>
        Play<span className="text-primary">Slot</span>
      </Link>

      <Card className="w-full max-w-md text-center">
        <CardHeader className="items-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-500 mb-2">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <CardTitle className="text-2xl">Admin Registration Restricted</CardTitle>
          <CardDescription>
            Public admin signups are disabled. Only the authorized PlaySlot Admin can sign in to manage sports centers.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Button asChild className="w-full">
            <Link href="/admin/login">Go to Admin Login</Link>
          </Button>
          <Button asChild variant="outline" className="w-full">
            <Link href="/signup">Register as a Player</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
