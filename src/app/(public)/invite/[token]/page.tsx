"use client";

import { use, useEffect, useState } from "react";
import { Users, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { formatInr, minutesToTime12, safeJsonParse } from "@/lib/utils";

interface InviteDetail {
  token: string;
  totalShares: number;
  shareAmount: number;
  paidShares: number;
  participants: string;
  booking: {
    bookingCode: string;
    totalInr: number;
    venue: { name: string; city: string; address: string };
    user: { name: string };
    slots: { slotDate: string; startMinute: number; endMinute: number; court: { name: string; sport: { emoji: string } } }[];
  };
}

export default function SplitInvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  const [invite, setInvite] = useState<InviteDetail | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [paying, setPaying] = useState(false);

  async function load() {
    const res = await fetch(`/api/split/${encodeURIComponent(token)}`);
    if (res.ok) {
      const d = await res.json();
      setInvite(d.invite);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function payShare(e: React.FormEvent) {
    e.preventDefault();
    setPaying(true);
    try {
      const res = await fetch(`/api/split/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email }),
      });
      const d = await res.json();
      if (!res.ok) {
        toast.error(d.error ?? "Failed to record share");
        return;
      }
      toast.success("Your share is paid! See you on the turf.");
      setName("");
      setEmail("");
      load();
    } finally {
      setPaying(false);
    }
  }

  if (!invite) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 text-sm text-muted-foreground">
        Loading team match invite...
      </div>
    );
  }

  const participants = safeJsonParse<{ name: string; email: string; paid: boolean }[]>(
    invite.participants,
    []
  );
  const slot = invite.booking.slots[0];

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-background">
      <Card className="max-w-lg w-full border-primary/40">
        <CardHeader>
          <Badge className="w-fit mb-1">Team Split Invite</Badge>
          <CardTitle className="text-2xl">{invite.booking.venue.name}</CardTitle>
          <p className="text-xs text-muted-foreground">
            Organized by {invite.booking.user.name} &bull; {invite.booking.bookingCode}
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          {slot && (
            <div className="rounded-xl bg-secondary p-3 text-xs font-medium">
              {slot.court.sport.emoji} {slot.court.name} &bull; {slot.slotDate}{" "}
              {minutesToTime12(slot.startMinute)}–{minutesToTime12(slot.endMinute)}
            </div>
          )}

          <div className="flex items-center justify-between rounded-xl border border-border p-3">
            <span className="text-sm flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" />
              {invite.paidShares} of {invite.totalShares} shares paid
            </span>
            <span className="font-display text-lg font-bold text-primary">
              {formatInr(invite.shareAmount)} / player
            </span>
          </div>

          <div className="space-y-1.5">
            {participants.map((p, idx) => (
              <div key={idx} className="flex items-center justify-between text-xs rounded-lg bg-muted/60 px-3 py-2">
                <span>{p.name}</span>
                <span className="text-primary font-semibold inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Paid
                </span>
              </div>
            ))}
          </div>

          {invite.paidShares < invite.totalShares ? (
            <form onSubmit={payShare} className="space-y-3 border-t border-border pt-3">
              <div className="space-y-1">
                <Label>Your Name</Label>
                <Input required value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Your Email</Label>
                <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <Button type="submit" className="w-full" disabled={paying}>
                {paying ? "Paying..." : `Pay My Share (${formatInr(invite.shareAmount)})`}
              </Button>
            </form>
          ) : (
            <p className="text-center text-sm font-semibold text-primary">
              All team shares are settled!
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
