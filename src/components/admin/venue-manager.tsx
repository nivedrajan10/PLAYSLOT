"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Upload, Plus, MapPin, Trash2, ExternalLink, Trees, X } from "lucide-react";
import { toast } from "sonner";
import { PortalShell } from "@/components/layout/portal-shell";
import { ADMIN_NAV } from "@/components/layout/portal-nav";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { LocationPicker } from "@/components/map/location-picker";
import { safeJsonParse, formatInr } from "@/lib/utils";

const AMENITY_OPTIONS = [
  "parking",
  "floodlights",
  "washroom",
  "equipment_rental",
  "locker",
  "cafe",
  "first_aid",
];

interface SportOpt {
  id: string;
  name: string;
  emoji: string;
  defaultDurationMin: number;
}

interface VenueRow {
  id: string;
  name: string;
  slug: string;
  city: string;
  address: string;
  latitude: number;
  longitude: number;
  status: string;
  isIndoor: boolean;
  isFreeBooking: boolean;
  amenities: string;
  photos: string;
  courts: {
    id: string;
    name: string;
    basePriceInr: number;
    slotDurationMin: number;
    sport: { emoji: string; name: string };
  }[];
  _count: { bookings: number };
}

export function VenueManager({ mode }: { mode: "paid" | "free" }) {
  const isFree = mode === "free";

  const [venues, setVenues] = useState<VenueRow[]>([]);
  const [sports, setSports] = useState<SportOpt[]>([]);

  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [description, setDescription] = useState("");
  const [rules, setRules] = useState(
    isFree
      ? "Open to local community players. Keep ground clean and vacate on time."
      : "Non-marking sports shoes mandatory."
  );
  const [gstin, setGstin] = useState("");
  const [lat, setLat] = useState(12.9716);
  const [lng, setLng] = useState(77.5946);
  const [openTime, setOpenTime] = useState("06:00");
  const [closeTime, setCloseTime] = useState("21:00");
  const [isIndoor, setIsIndoor] = useState(false);
  const [policy, setPolicy] = useState("FREE_BEFORE_4H");
  const [amenities, setAmenities] = useState<string[]>(["parking", "floodlights", "washroom"]);
  const [photos, setPhotos] = useState<string[]>([]);
  const [holidaysInput, setHolidaysInput] = useState("");

  const [sportId, setSportId] = useState("");
  const [courtName, setCourtName] = useState(
    isFree ? "Community Ground 1" : "Main Turf / Court 1"
  );
  const [slotDurationMin, setSlotDurationMin] = useState(60);
  const [basePriceInr, setBasePriceInr] = useState(isFree ? 0 : 1000);
  const [capacity, setCapacity] = useState(12);

  const [saving, setSaving] = useState(false);
  const [editingPinVenue, setEditingPinVenue] = useState<{
    id: string;
    name: string;
    address: string;
    city: string;
    lat: number;
    lng: number;
  } | null>(null);
  const [savingPin, setSavingPin] = useState(false);

  async function load() {
    const scope = isFree ? "free" : "paid";
    const [vRes, sRes] = await Promise.all([
      fetch(`/api/admin/venues?scope=${scope}`),
      fetch("/api/sports"),
    ]);
    if (vRes.ok) {
      const data = await vRes.json();
      setVenues(data.venues ?? []);
    }
    if (sRes.ok) {
      const sData = await sRes.json();
      setSports(sData.sports ?? []);
      if (sData.sports?.[0]) {
        setSportId((prev) => prev || sData.sports[0].id);
      }
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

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
    if (!isFree && basePriceInr < 50) {
      toast.error("Paid sports centers must set a slot price of at least ₹50");
      return;
    }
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
          gstin: isFree ? undefined : gstin || undefined,
          latitude: lat,
          longitude: lng,
          openTime,
          closeTime,
          isIndoor,
          isFreeBooking: isFree,
          cancellationPolicy: isFree ? "FREE_BEFORE_4H" : policy,
          amenities,
          photos,
          holidays,
          ...(sportId && courtName.trim()
            ? {
                initialCourt: {
                  sportId,
                  name: courtName.trim(),
                  slotDurationMin,
                  basePriceInr: isFree ? 0 : basePriceInr,
                  capacity,
                },
              }
            : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(
          data.error ??
            (isFree
              ? "Failed to create free booking ground"
              : "Failed to create sports center")
        );
        return;
      }
      toast.success(
        isFree
          ? `${name} is now live in the Free Grounds section!`
          : `${name} is now live for player bookings!`
      );
      setName("");
      setCity("");
      setAddress("");
      setPhone("");
      setDescription("");
      setPhotos([]);
      load();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string, venueName: string) {
    const res = await fetch(`/api/admin/venues?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      toast.error("Could not delete ground");
      return;
    }
    toast.success(`Removed ${venueName}`);
    load();
  }

  async function handleSavePin() {
    if (!editingPinVenue) return;
    setSavingPin(true);
    try {
      const res = await fetch("/api/admin/venues", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingPinVenue.id,
          latitude: editingPinVenue.lat,
          longitude: editingPinVenue.lng,
        }),
      });
      if (!res.ok) {
        const d = await res.json();
        toast.error(d.error ?? "Failed to update map pin");
        return;
      }
      toast.success(`Updated exact map pin for ${editingPinVenue.name}`);
      setEditingPinVenue(null);
      load();
    } finally {
      setSavingPin(false);
    }
  }

  return (
    <PortalShell
      portalTitle={isFree ? "Manage Free Sports Grounds" : "Manage Sports Centers"}
      badgeText="Admin"
      userName="PlaySlot Admin"
      userEmail="admin@playslot.in"
      navItems={ADMIN_NAV}
      loginHref="/admin/login"
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-3">
        <div className="flex items-center gap-2 text-sm">
          {isFree ? (
            <>
              <Trees className="h-4 w-4 text-primary" />
              <span>
                <strong>Free Booking Grounds Section</strong> — Grounds added here are ₹0 and appear only in the Free Grounds section.
              </span>
            </>
          ) : (
            <span>
              <strong>Paid Sports Centers Section</strong> — Want to list a ₹0 community ground?{" "}
              <Link href="/admin/free-grounds" className="text-primary font-semibold hover:underline">
                Go to Free Grounds
              </Link>
            </span>
          )}
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href={isFree ? "/free-grounds" : "/explore"} target="_blank">
            <ExternalLink className="h-3.5 w-3.5" />
            {isFree ? "View Public Free Grounds" : "View Public Explore"}
          </Link>
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>
              {isFree ? "Add Free Booking Ground" : "Add New Sports Center"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="v-name">
                  {isFree ? "Free Ground Name" : "Sports Center Name"}
                </Label>
                <Input
                  id="v-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={
                    isFree
                      ? "e.g. Municipal Youth Football Ground"
                      : "e.g. GreenField Turf Arena"
                  }
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="v-city">Place / City</Label>
                  <Input
                    id="v-city"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Kochi, Bengaluru..."
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="v-phone">Contact Phone</Label>
                  <Input
                    id="v-phone"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98..."
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="v-addr">Full Address / Landmark</Label>
                <Input
                  id="v-addr"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Street, Locality, Landmark"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="v-desc">Description</Label>
                <Textarea
                  id="v-desc"
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={
                    isFree
                      ? "Describe this shared free ground, pitch type, and community guidelines..."
                      : "Describe your turf, lighting, parking, and facilities..."
                  }
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="v-open">Opens At</Label>
                  <Input
                    id="v-open"
                    type="time"
                    value={openTime}
                    onChange={(e) => setOpenTime(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="v-close">Closes At</Label>
                  <Input
                    id="v-close"
                    type="time"
                    value={closeTime}
                    onChange={(e) => setCloseTime(e.target.value)}
                  />
                </div>
              </div>

              {/* First Court / Ground Setup */}
              <div className="rounded-xl border border-primary/30 bg-primary/5 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-primary">
                    {isFree
                      ? "Initial Free Ground & Slot Setup"
                      : "Initial Court / Turf & Slot Price"}
                  </p>
                  {isFree && <Badge variant="default">Free • ₹0</Badge>}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label htmlFor="c-sport">Sport</Label>
                    <select
                      id="c-sport"
                      value={sportId}
                      onChange={(e) => setSportId(e.target.value)}
                      className="flex h-9 w-full rounded-lg border border-input bg-background px-2 text-xs"
                    >
                      {sports.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.emoji} {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="c-name">
                      {isFree ? "Ground / Pitch Name" : "Court / Turf Name"}
                    </Label>
                    <Input
                      id="c-name"
                      className="h-9 text-xs"
                      value={courtName}
                      onChange={(e) => setCourtName(e.target.value)}
                    />
                  </div>
                </div>
                <div className={`grid gap-2 ${isFree ? "grid-cols-2" : "grid-cols-3"}`}>
                  <div className="space-y-1">
                    <Label htmlFor="c-dur">Slot</Label>
                    <select
                      id="c-dur"
                      value={slotDurationMin}
                      onChange={(e) => setSlotDurationMin(Number(e.target.value))}
                      className="flex h-9 w-full rounded-lg border border-input bg-background px-2 text-xs"
                    >
                      <option value={30}>30 min</option>
                      <option value={60}>60 min</option>
                      <option value={90}>90 min</option>
                    </select>
                  </div>
                  {!isFree && (
                    <div className="space-y-1">
                      <Label htmlFor="c-price">Price (₹)</Label>
                      <Input
                        id="c-price"
                        type="number"
                        min={50}
                        className="h-9 text-xs"
                        value={basePriceInr}
                        onChange={(e) => setBasePriceInr(Number(e.target.value))}
                      />
                    </div>
                  )}
                  <div className="space-y-1">
                    <Label htmlFor="c-cap">Players</Label>
                    <Input
                      id="c-cap"
                      type="number"
                      className="h-9 text-xs"
                      value={capacity}
                      onChange={(e) => setCapacity(Number(e.target.value))}
                    />
                  </div>
                </div>
              </div>

              {!isFree && (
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
                    <Input
                      id="v-gst"
                      value={gstin}
                      onChange={(e) => setGstin(e.target.value)}
                      placeholder="Optional"
                    />
                  </div>
                </div>
              )}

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
                <Input
                  id="v-hol"
                  value={holidaysInput}
                  onChange={(e) => setHolidaysInput(e.target.value)}
                  placeholder="2026-12-25"
                />
              </div>

              <LocationPicker
                lat={lat}
                lng={lng}
                defaultSearchHint={[address, city].filter(Boolean).join(", ")}
                onChange={(newLat, newLng) => {
                  setLat(newLat);
                  setLng(newLng);
                }}
                onSuggestCity={(suggested) => {
                  if (!city.trim()) setCity(suggested);
                }}
                heightClass="h-56"
              />

              <div className="space-y-1">
                <Label htmlFor="v-photo">
                  {isFree ? "Upload Ground Photo" : "Upload Center Photo"}
                </Label>
                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-border px-3 py-2 text-xs text-muted-foreground hover:border-primary">
                  <Upload className="h-4 w-4 text-primary" />
                  <span>Choose JPEG/PNG/WebP ({photos.length} uploaded)</span>
                  <input
                    id="v-photo"
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleFileUpload}
                  />
                </label>
              </div>

              <div className="space-y-1">
                <Label htmlFor="v-rules">Ground / House Rules</Label>
                <Input
                  id="v-rules"
                  value={rules}
                  onChange={(e) => setRules(e.target.value)}
                />
              </div>

              <Button type="submit" className="w-full" disabled={saving}>
                <Plus className="h-4 w-4" />
                {saving
                  ? "Publishing..."
                  : isFree
                  ? "Publish Free Ground"
                  : "Publish Sports Center"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>
              {isFree
                ? `Free Booking Grounds (${venues.length})`
                : `Your Paid Sports Centers (${venues.length})`}
            </CardTitle>
            <Button asChild variant="outline" size="sm">
              <Link href="/admin/courts">Manage Courts &amp; Slots</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {venues.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-10 text-center space-y-2">
                <p className="font-semibold">
                  {isFree
                    ? "No free booking grounds added yet"
                    : "No sports centers added yet"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {isFree
                    ? "Use the form on the left to add a ₹0 shared community sports ground. Only free grounds added here will appear in the public Free Grounds section."
                    : "Use the form on the left to add your first paid sports center, set opening hours, and publish live slots for players."}
                </p>
              </div>
            ) : (
              venues.map((v) => {
                const ams = safeJsonParse<string[]>(v.amenities, []);
                return (
                  <div key={v.id} className="rounded-xl border border-border p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold">{v.name}</h3>
                          <Badge variant={v.status === "APPROVED" ? "default" : "warning"}>
                            {v.status}
                          </Badge>
                          {v.isFreeBooking && (
                            <Badge variant="solid">FREE GROUND</Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                          <MapPin className="h-3 w-3 text-primary" /> {v.city} &bull; {v.address}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setEditingPinVenue({
                              id: v.id,
                              name: v.name,
                              address: v.address,
                              city: v.city,
                              lat: v.latitude,
                              lng: v.longitude,
                            })
                          }
                        >
                          <MapPin className="h-3.5 w-3.5 text-primary" /> Fix Pin
                        </Button>
                        <Button asChild size="sm" variant="ghost">
                          <Link href={`/venues/${v.slug}`}>
                            <ExternalLink className="h-3.5 w-3.5" /> View
                          </Link>
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleDelete(v.id, v.name)}
                          aria-label={`Delete ${v.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      </div>
                    </div>

                    {v.courts.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {v.courts.map((c) => (
                          <span
                            key={c.id}
                            className="rounded-lg bg-primary/10 text-primary px-2.5 py-1 text-xs font-medium"
                          >
                            {c.sport.emoji} {c.name} ({c.slotDurationMin}m &bull;{" "}
                            {v.isFreeBooking || c.basePriceInr === 0
                              ? "FREE"
                              : formatInr(c.basePriceInr)}
                            )
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-1">
                      {ams.map((a) => (
                        <span
                          key={a}
                          className="rounded bg-secondary px-2 py-0.5 text-[11px] capitalize"
                        >
                          {a.replace("_", " ")}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>

      {editingPinVenue && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <Card className="w-full max-w-xl border-primary/50">
            <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
              <div>
                <CardTitle className="text-lg">
                  Update Exact Map Pin — {editingPinVenue.name}
                </CardTitle>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {editingPinVenue.address}, {editingPinVenue.city}
                </p>
              </div>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label="Close pin editor"
                onClick={() => setEditingPinVenue(null)}
              >
                <X className="h-4 w-4" />
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              <LocationPicker
                lat={editingPinVenue.lat}
                lng={editingPinVenue.lng}
                defaultSearchHint={`${editingPinVenue.name}, ${editingPinVenue.address}, ${editingPinVenue.city}`}
                onChange={(newLat, newLng) =>
                  setEditingPinVenue((prev) =>
                    prev ? { ...prev, lat: newLat, lng: newLng } : null
                  )
                }
                heightClass="h-72"
              />
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditingPinVenue(null)}
                >
                  Cancel
                </Button>
                <Button type="button" disabled={savingPin} onClick={handleSavePin}>
                  {savingPin ? "Saving Pin..." : "Save Exact Pin"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </PortalShell>
  );
}
