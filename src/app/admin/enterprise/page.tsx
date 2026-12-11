"use client";

import { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import { toast } from "sonner";
import { PortalShell } from "@/components/layout/portal-shell";
import { ADMIN_NAV } from "@/components/layout/portal-nav";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { formatInr, minutesToTime12 } from "@/lib/utils";

interface CorporateRow {
  id: string;
  companyName: string;
  gstin: string;
  contactName: string;
  contactEmail: string;
  discountPct: number;
  venue: { name: string };
}

interface RecurringRow {
  id: string;
  title: string;
  dayOfWeek: number;
  startMinute: number;
  endMinute: number;
  startDate: string;
  endDate: string;
  status: string;
  court: { name: string; sport: { emoji: string } };
  corporateAccount: { companyName: string } | null;
  _count: { bookings: number };
}

interface InvoiceRow {
  id: string;
  bookingCode: string;
  invoiceNumber: string;
  subtotalInr: number;
  discountInr: number;
  gstInr: number;
  totalInr: number;
  createdAt: string;
  user: { name: string; email: string };
  venue: { name: string; address: string; gstin: string | null };
  corporateAccount: { companyName: string; gstin: string } | null;
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export default function AdminEnterprisePage() {
  const [corporates, setCorporates] = useState<CorporateRow[]>([]);
  const [recurrings, setRecurrings] = useState<RecurringRow[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [venues, setVenues] = useState<{ id: string; name: string }[]>([]);
  const [courts, setCourts] = useState<{ id: string; name: string; venueId: string }[]>([]);
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceRow | null>(null);

  // Corporate form
  const [corpVenueId, setCorpVenueId] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [gstin, setGstin] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("+919845001122");
  const [discountPct, setDiscountPct] = useState(10);

  // Recurring form
  const [recCourtId, setRecCourtId] = useState("");
  const [recCorpId, setRecCorpId] = useState("");
  const [recTitle, setRecTitle] = useState("Saturday Evening Corporate Turf");
  const [dayOfWeek, setDayOfWeek] = useState(6);
  const [startHour, setStartHour] = useState(18);
  const [endHour, setEndHour] = useState(20);
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 60);
    return d.toISOString().slice(0, 10);
  });

  async function loadAll() {
    const [eRes, vRes, cRes] = await Promise.all([
      fetch("/api/admin/enterprise"),
      fetch("/api/admin/venues"),
      fetch("/api/admin/courts"),
    ]);
    if (eRes.ok) {
      const d = await eRes.json();
      setCorporates(d.corporates ?? []);
      setRecurrings(d.recurrings ?? []);
      setInvoices(d.invoices ?? []);
    }
    if (vRes.ok) {
      const v = await vRes.json();
      setVenues(v.venues ?? []);
      if (v.venues?.[0]) setCorpVenueId((p) => p || v.venues[0].id);
    }
    if (cRes.ok) {
      const c = await cRes.json();
      setCourts(c.courts ?? []);
      if (c.courts?.[0]) setRecCourtId((p) => p || c.courts[0].id);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function createCorporate(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/enterprise", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "CORPORATE",
        venueId: corpVenueId,
        companyName,
        gstin,
        contactName,
        contactEmail,
        contactPhone,
        discountPct,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error ?? "Failed to create corporate account");
      return;
    }
    toast.success(`Added corporate account ${companyName}`);
    setCompanyName("");
    setGstin("");
    loadAll();
  }

  async function createRecurring(e: React.FormEvent) {
    e.preventDefault();
    const court = courts.find((c) => c.id === recCourtId);
    if (!court) return;
    const res = await fetch("/api/admin/enterprise", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "RECURRING",
        venueId: court.venueId,
        courtId: court.id,
        corporateAccountId: recCorpId || null,
        title: recTitle,
        dayOfWeek,
        startMinute: startHour * 60,
        endMinute: endHour * 60,
        startDate,
        endDate,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error ?? "Recurring booking conflict");
      return;
    }
    toast.success(`Created ${data.createdBookings} recurring bookings!`);
    loadAll();
  }

  return (
    <PortalShell
      portalTitle="Enterprise: Corporate, Recurring & GST Invoices"
      badgeText="Venue Admin"
      userName="Venue Partner"
      userEmail="admin1@playslot.in"
      navItems={ADMIN_NAV}
      loginHref="/admin/login"
    >
      <div className="space-y-6">
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Corporate Account Form */}
          <Card>
            <CardHeader>
              <CardTitle>Register Corporate Account</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={createCorporate} className="space-y-3">
                <div className="space-y-1">
                  <Label>Venue</Label>
                  <select
                    value={corpVenueId}
                    onChange={(e) => setCorpVenueId(e.target.value)}
                    className="flex h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
                  >
                    {venues.map((v) => (
                      <option key={v.id} value={v.id}>{v.name}</option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label>Company Name</Label>
                    <Input required value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder="Acme Tech Pvt Ltd" />
                  </div>
                  <div className="space-y-1">
                    <Label>GSTIN</Label>
                    <Input required value={gstin} onChange={(e) => setGstin(e.target.value)} placeholder="29AABCA1234F1Z5" />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <Label>Contact</Label>
                    <Input required value={contactName} onChange={(e) => setContactName(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label>Email</Label>
                    <Input type="email" required value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label>Discount %</Label>
                    <Input type="number" value={discountPct} onChange={(e) => setDiscountPct(Number(e.target.value))} />
                  </div>
                </div>
                <Button type="submit" className="w-full">Add Corporate Client</Button>
              </form>
            </CardContent>
          </Card>

          {/* Recurring / Bulk Booking Form */}
          <Card>
            <CardHeader>
              <CardTitle>Create Bulk / Recurring Series</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={createRecurring} className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label>Court</Label>
                    <select
                      value={recCourtId}
                      onChange={(e) => setRecCourtId(e.target.value)}
                      className="flex h-10 w-full rounded-lg border border-input bg-background px-2 text-sm"
                    >
                      {courts.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label>Corporate (Optional)</Label>
                    <select
                      value={recCorpId}
                      onChange={(e) => setRecCorpId(e.target.value)}
                      className="flex h-10 w-full rounded-lg border border-input bg-background px-2 text-sm"
                    >
                      <option value="">Direct / Walk-in</option>
                      {corporates.map((c) => (
                        <option key={c.id} value={c.id}>{c.companyName}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="space-y-1">
                  <Label>Series Title</Label>
                  <Input required value={recTitle} onChange={(e) => setRecTitle(e.target.value)} />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <Label>Weekday</Label>
                    <select
                      value={dayOfWeek}
                      onChange={(e) => setDayOfWeek(Number(e.target.value))}
                      className="flex h-10 w-full rounded-lg border border-input bg-background px-2 text-sm"
                    >
                      {WEEKDAYS.map((w, idx) => (
                        <option key={w} value={idx}>{w}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label>Start Hr</Label>
                    <Input type="number" min={6} max={22} value={startHour} onChange={(e) => setStartHour(Number(e.target.value))} />
                  </div>
                  <div className="space-y-1">
                    <Label>End Hr</Label>
                    <Input type="number" min={7} max={23} value={endHour} onChange={(e) => setEndHour(Number(e.target.value))} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label>Start Date</Label>
                    <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label>End Date</Label>
                    <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
                  </div>
                </div>
                <Button type="submit" variant="outline" className="w-full">
                  Generate Recurring Reservations
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>

        {/* Active Corporate & Recurring Lists */}
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Corporate Accounts ({corporates.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {corporates.map((c) => (
                <div key={c.id} className="rounded-xl border border-border p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm">{c.companyName}</span>
                    <Badge>{c.discountPct}% Corp Discount</Badge>
                  </div>
                  <p className="text-muted-foreground">
                    GSTIN: {c.gstin} &bull; {c.contactName} ({c.contactEmail})
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Recurring Series ({recurrings.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {recurrings.map((r) => (
                <div key={r.id} className="rounded-xl border border-border p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm">
                      {r.court.sport.emoji} {r.title}
                    </span>
                    <Badge>{r._count.bookings} bookings</Badge>
                  </div>
                  <p className="text-muted-foreground">
                    Every {WEEKDAYS[r.dayOfWeek]} {minutesToTime12(r.startMinute)}–{minutesToTime12(r.endMinute)} &bull; {r.startDate} to {r.endDate}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        {/* GST Invoices */}
        <Card>
          <CardHeader>
            <CardTitle>GST Tax Invoices</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {invoices.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-border p-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-sm">
                    {inv.invoiceNumber} &bull; {inv.venue.name}
                  </p>
                  <p className="text-muted-foreground">
                    Billed to: {inv.corporateAccount ? `${inv.corporateAccount.companyName} (GSTIN: ${inv.corporateAccount.gstin})` : inv.user.name} &bull; Subtotal {formatInr(inv.subtotalInr)} + GST {formatInr(inv.gstInr)} ={" "}
                    <strong className="text-foreground">{formatInr(inv.totalInr)}</strong>
                  </p>
                </div>
                <Button size="sm" variant="outline" onClick={() => setSelectedInvoice(inv)}>
                  <Printer className="h-3.5 w-3.5" /> View Tax Invoice
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>

        {selectedInvoice && (
          <Card className="border-primary">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Tax Invoice — {selectedInvoice.invoiceNumber}</CardTitle>
              <div className="flex gap-2 no-print">
                <Button size="sm" onClick={() => window.print()}>Print / Save PDF</Button>
                <Button size="sm" variant="ghost" onClick={() => setSelectedInvoice(null)}>Close</Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p><strong>Supplier:</strong> {selectedInvoice.venue.name} ({selectedInvoice.venue.gstin ?? "GST Unregistered"})</p>
              <p><strong>Address:</strong> {selectedInvoice.venue.address}</p>
              <p><strong>Recipient:</strong> {selectedInvoice.corporateAccount?.companyName ?? selectedInvoice.user.name}</p>
              {selectedInvoice.corporateAccount?.gstin && (
                <p><strong>Recipient GSTIN:</strong> {selectedInvoice.corporateAccount.gstin}</p>
              )}
              <div className="border-t border-border pt-2 mt-2 space-y-1">
                <div className="flex justify-between"><span>Slot Charges</span><span>{formatInr(selectedInvoice.subtotalInr)}</span></div>
                <div className="flex justify-between"><span>Discount</span><span>-{formatInr(selectedInvoice.discountInr)}</span></div>
                <div className="flex justify-between"><span>IGST / CGST+SGST (18%)</span><span>{formatInr(selectedInvoice.gstInr)}</span></div>
                <div className="flex justify-between font-bold text-base border-t border-border pt-1">
                  <span>Grand Total</span>
                  <span>{formatInr(selectedInvoice.totalInr)}</span>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </PortalShell>
  );
}
