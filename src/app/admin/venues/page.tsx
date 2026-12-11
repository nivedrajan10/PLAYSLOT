"use client";

import { useEffect, useState } from "react";
import { Upload, Plus, MapPin } from "lucide-react";
import { toast } from "sonner";
import { PortalShell } from "@/components/layout/portal-shell";
import { ADMIN_NAV } from "@/components/layout/portal-nav";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { LeafletMap } from "@/components/map/leaflet-map";
import { safeJsonParse } from "@/lib/utils";

const AMENITY_OPTIONS = [
  "parking",
  "floodlights",
  "washroom",
  "equipment_rental",
  "locker",
  "cafe",
  "first_aid",
];

interface VenueRow {
  id: string;
  name: string;
  slug: string;
  city: string;
  address: string;
  status: string;
  isIndoor: boolean;
  amenities: string;
  photos: string;
  _count: { courts: number; bookings: number };
}

export default function AdminVenuesPage() {
  const [venues, setVenues] = useState<VenueRow[]>([]);
  const [name, setName] = useState("");
  const [city, setCity] = useState("Bengaluru");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("+918041234500");
  const [description, setDescription] = useState("");
  const [rules, setRules] = useState("Non-marking sports shoes mandatory.");
  const [gstin, setGstin] = useState("");
  const [lat, setLat] = useState(12.9716);
  const [lng, setLng] = useState(77.5946);
  const [isIndoor, setIsIndoor] = useState(false);
  const [policy, setPolicy] = useState("FREE_BEFORE_4H");
  const [amenities, setAmenities] = useState<string[]>(["parking", "floodlights", "washroom"]);
  const [photos, setPhotos] = useState<string[]>([]);
  const [holidaysInput, setHolidaysInput] = useState("");
  const [saving, setSaving] = useState(false);

  async function load() {
    const res = await fetch("/api/admin/venues");
    if (res.ok) {
      const data = await res.json();
      setVenues(data.venues ?? []);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/uploads", { method: "POST", body: fd });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error ?? "Upload failed");
      return;
    }
    setPhotos((prev) => [...prev, data.url]);
    toast.success("Photo uploaded");
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const holidays = holidaysInput
        .split(",")
        .map((s) => s.trim())
        .filter((s) => /^\d{4}-\d{2}-\d{2}$/.test(s));

      const res = await fetch("/api/admin/venues", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          city,
          address,
          phone,
          description,
          rules,
          gstin: gstin || undefined,
          latitude: lat,
          longitude: lng,
          isIndoor,
          cancellationPolicy: policy,
          amenities,
          photos,
          holidays,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to submit venue");
        return;
      }
      toast.success("Venue submitted for Super Admin approval!");
      setName("");
      setAddress("");
      setDescription("");
      setPhotos([]);
      load();
    } finally {
      setSaving(false);
    }
  }

  return (
    <PortalShell
      portalTitle="My Sports Venues"
      badgeText="Venue Admin"
      userName="Venue Partner"
      userEmail="admin1@playslot.in"
      navItems={ADMIN_NAV}
      loginHref="/admin/login"
    >
      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Add New Venue</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="v-name">Venue Name</Label>
                <Input id="v-name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Koramangala Pro Turf" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="v-city">City</Label>
                  <select
                    id="v-city"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="flex h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
                  >
                    <option value="Bengaluru">Bengaluru</option>
                    <option value="Mumbai">Mumbai</option>
                    <option value="Delhi NCR">Delhi NCR</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="v-phone">Contact Phone</Label>
                  <Input id="v-phone" required value={phone} onChange={(e) => setPhone(e.target.value)} />
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="v-addr">Full Address</Label>
                <Input id="v-addr" required value={address} onChange={(e) => setAddress(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="v-desc">Description</Label>
                <Textarea id="v-desc" required value={description} onChange={(e) => setDescription(e.target.value)} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="v-pol">Cancellation Policy</Label>
                  <select
                    id="v-pol"
                    value={policy}
                    onChange={(e) => setPolicy(e.target.value)}
                    className="flex h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
                  >
                    <option value="FREE_BEFORE_4H">Free 4h before</option>
                    <option value="PARTIAL_BEFORE_2H">50% 2h before</option>
                    <option value="NON_REFUNDABLE">Non-refundable</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="v-gst">GSTIN (Optional)</Label>
                  <Input id="v-gst" value={gstin} onChange={(e) => setGstin(e.target.value)} placeholder="29AABCA..." />
                </div>
              </div>
              <div className="space-y-1">
                <Label>Amenities</Label>
                <div className="flex flex-wrap gap-1.5">
                  {AMENITY_OPTIONS.map((am) => {
                    const checked = amenities.includes(am);
                    return (
                      <button
                        key={am}
                        type="button"
                        onClick={() =>
                          setAmenities((prev) =>
                            checked ? prev.filter((x) => x !== am) : [...prev, am]
                          )
                        }
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium capitalize ${
                          checked
                            ? "border-primary bg-primary/15 text-primary"
                            : "border-border text-muted-foreground"
                        }`}
                      >
                        {am.replace("_", " ")}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <input
                  id="v-indoor"
                  type="checkbox"
                  checked={isIndoor}
                  onChange={(e) => setIsIndoor(e.target.checked)}
                />
                <Label htmlFor="v-indoor">Indoor Facility</Label>
              </div>
              <div className="space-y-1">
                <Label htmlFor="v-hol">Holiday Dates (comma-separated YYYY-MM-DD)</Label>
                <Input id="v-hol" value={holidaysInput} onChange={(e) => setHolidaysInput(e.target.value)} placeholder="2026-12-25, 2027-01-26" />
              </div>
              <div className="space-y-1">
                <Label>Pin Location on Map ({lat}, {lng})</Label>
                <LeafletMap
                  centerLat={lat}
                  centerLng={lng}
                  interactivePicker
                  onPickLocation={(newLat, newLng) => {
                    setLat(newLat);
                    setLng(newLng);
                  }}
                  heightClass="h-44"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="v-photo">Upload Venue Photo</Label>
                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-border px-3 py-2 text-xs text-muted-foreground hover:border-primary">
                  <Upload className="h-4 w-4 text-primary" />
                  <span>Choose JPEG/PNG/WebP ({photos.length} uploaded)</span>
                  <input id="v-photo" type="file" accept="image/*" className="hidden" onChange={handleFileUpload} />
                </label>
              </div>
              <div className="space-y-1">
                <Label htmlFor="v-rules">House Rules</Label>
                <Input id="v-rules" value={rules} onChange={(e) => setRules(e.target.value)} />
              </div>
              <Button type="submit" className="w-full" disabled={saving}>
                <Plus className="h-4 w-4" /> {saving ? "Submitting..." : "Create Venue"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Your Venues ({venues.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {venues.map((v) => {
              const ams = safeJsonParse<string[]>(v.amenities, []);
              return (
                <div key={v.id} className="rounded-xl border border-border p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold">{v.name}</h3>
                        <Badge
                          variant={
                            v.status === "APPROVED"
                              ? "default"
                              : v.status === "PENDING"
                              ? "warning"
                              : "destructive"
                          }
                        >
                          {v.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                        <MapPin className="h-3 w-3 text-primary" /> {v.city} &bull; {v.address}
                      </p>
                    </div>
                    <span className="text-xs font-medium text-muted-foreground">
                      {v._count.courts} courts &bull; {v._count.bookings} bookings
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {ams.map((a) => (
                      <span key={a} className="rounded bg-secondary px-2 py-0.5 text-[11px] capitalize">
                        {a.replace("_", " ")}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </PortalShell>
  );
}
