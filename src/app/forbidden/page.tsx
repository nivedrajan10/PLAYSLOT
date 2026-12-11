import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default async function ForbiddenPage({
  searchParams,
}: {
  searchParams: Promise<{ required?: string }>;
}) {
  const params = await searchParams;
  const required = params.required ?? "authorized";

  const loginMap: Record<string, { label: string; href: string }> = {
    SUPER_ADMIN: { label: "Super Admin Login", href: "/super-admin/login" },
    VENUE_ADMIN: { label: "Venue Admin Login", href: "/admin/login" },
    USER: { label: "Player Login", href: "/login" },
  };
  const target = loginMap[required] ?? { label: "Go Home", href: "/" };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-background">
      <Card className="max-w-md w-full text-center">
        <CardHeader className="items-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-destructive/15 text-destructive mb-2">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <CardTitle className="text-2xl">Access Restricted (403)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Your current account role cannot access this portal. This section requires{" "}
            <span className="font-semibold text-foreground">
              {required.replace("_", " ")}
            </span>{" "}
            privileges.
          </p>
          <div className="flex flex-col sm:flex-row gap-2 justify-center">
            <Button asChild variant="outline">
              <Link href="/">Back to Home</Link>
            </Button>
            <Button asChild>
              <Link href={target.href}>{target.label}</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
