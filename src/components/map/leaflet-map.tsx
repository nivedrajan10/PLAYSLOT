"use client";

import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";

export interface MapMarkerPoint {
  id: string;
  title: string;
  subtitle?: string;
  lat: number;
  lng: number;
  href?: string;
}

export function LeafletMap({
  centerLat = 12.9716,
  centerLng = 77.5946,
  zoom = 12,
  markers = [],
  interactivePicker = false,
  onPickLocation,
  heightClass = "h-72",
}: {
  centerLat?: number;
  centerLng?: number;
  zoom?: number;
  markers?: MapMarkerPoint[];
  interactivePicker?: boolean;
  onPickLocation?: (lat: number, lng: number) => void;
  heightClass?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);

  useEffect(() => {
    let active = true;
    async function init() {
      if (!containerRef.current) return;
      const L = (await import("leaflet")).default;
      if (!active || !containerRef.current) return;

      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }

      const map = L.map(containerRef.current).setView([centerLat, centerLng], zoom);
      mapRef.current = map;

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
      }).addTo(map);

      let pickerMarker: import("leaflet").CircleMarker | null = null;

      if (interactivePicker) {
        pickerMarker = L.circleMarker([centerLat, centerLng], {
          radius: 10,
          color: "#059669",
          fillColor: "#10b981",
          fillOpacity: 0.9,
          weight: 3,
        }).addTo(map);

        map.on("click", (e: import("leaflet").LeafletMouseEvent) => {
          const { lat, lng } = e.latlng;
          pickerMarker?.setLatLng([lat, lng]);
          onPickLocation?.(
            Math.round(lat * 10000) / 10000,
            Math.round(lng * 10000) / 10000
          );
        });
      }

      for (const m of markers) {
        const cm = L.circleMarker([m.lat, m.lng], {
          radius: 9,
          color: "#ffffff",
          fillColor: "#10b981",
          fillOpacity: 0.95,
          weight: 2,
        }).addTo(map);

        const safeTitle = m.title.replace(/</g, "&lt;");
        const safeSub = (m.subtitle ?? "").replace(/</g, "&lt;");
        const linkHtml = m.href
          ? `<br/><a href="${m.href}" style="color:#10b981;font-weight:600;text-decoration:underline;">View & Book</a>`
          : "";
        cm.bindPopup(`<strong>${safeTitle}</strong><br/><span>${safeSub}</span>${linkHtml}`);
      }
    }

    init();

    return () => {
      active = false;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [centerLat, centerLng, zoom, interactivePicker, markers, onPickLocation]);

  return (
    <div
      ref={containerRef}
      className={`w-full rounded-2xl border border-border overflow-hidden bg-muted ${heightClass}`}
      aria-label="Interactive venue map"
    />
  );
}
