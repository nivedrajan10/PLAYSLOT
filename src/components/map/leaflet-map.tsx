"use client";

import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import { getGoogleMapsDirectionsUrl, roundCoord } from "@/lib/geo";

export interface MapMarkerPoint {
  id: string;
  title: string;
  subtitle?: string;
  lat: number;
  lng: number;
  href?: string;
  isFree?: boolean;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function createPinSvg(color = "#10b981"): string {
  return `
    <svg width="28" height="36" viewBox="0 0 28 36" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter:drop-shadow(0 2px 4px rgba(0,0,0,0.4))">
      <path d="M14 0C6.268 0 0 6.268 0 14C0 24.5 14 36 14 36C14 36 28 24.5 28 14C28 6.268 21.732 0 14 0Z" fill="${color}" stroke="#ffffff" stroke-width="2"/>
      <circle cx="14" cy="14" r="5" fill="#ffffff"/>
    </svg>
  `;
}

export function LeafletMap({
  centerLat = 12.9716,
  centerLng = 77.5946,
  zoom = 13,
  markers = [],
  userLocation = null,
  interactivePicker = false,
  onPickLocation,
  heightClass = "h-72",
}: {
  centerLat?: number;
  centerLng?: number;
  zoom?: number;
  markers?: MapMarkerPoint[];
  userLocation?: { lat: number; lng: number } | null;
  interactivePicker?: boolean;
  onPickLocation?: (lat: number, lng: number) => void;
  heightClass?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const layerGroupRef = useRef<import("leaflet").LayerGroup | null>(null);
  const pickerMarkerRef = useRef<import("leaflet").Marker | null>(null);
  const streetLayerRef = useRef<import("leaflet").TileLayer | null>(null);
  const satelliteLayerRef = useRef<import("leaflet").TileLayer | null>(null);
  const onPickRef = useRef(onPickLocation);
  onPickRef.current = onPickLocation;

  const [mapReady, setMapReady] = useState(false);
  const [layerMode, setLayerMode] = useState<"street" | "satellite">("street");

  // Initialize Leaflet map once per mount / mode
  useEffect(() => {
    let active = true;
    let resizeTimer: ReturnType<typeof setTimeout> | null = null;

    async function init() {
      if (!containerRef.current) return;
      const L = (await import("leaflet")).default;
      if (!active || !containerRef.current) return;

      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }

      leafletRef.current = L;
      const map = L.map(containerRef.current, {
        zoomControl: true,
      }).setView([centerLat, centerLng], zoom);
      mapRef.current = map;

      const street = L.tileLayer(
        "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
          attribution: "&copy; OpenStreetMap contributors",
          maxZoom: 19,
        }
      );
      const satellite = L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        {
          attribution: "Tiles &copy; Esri",
          maxZoom: 19,
        }
      );
      streetLayerRef.current = street;
      satelliteLayerRef.current = satellite;
      street.addTo(map);

      layerGroupRef.current = L.layerGroup().addTo(map);

      if (interactivePicker) {
        const icon = L.divIcon({
          html: createPinSvg("#10b981"),
          className: "",
          iconSize: [28, 36],
          iconAnchor: [14, 36],
          popupAnchor: [0, -34],
        });

        const pickerMarker = L.marker([centerLat, centerLng], {
          icon,
          draggable: true,
        }).addTo(map);
        pickerMarkerRef.current = pickerMarker;

        pickerMarker.on("dragend", () => {
          const pos = pickerMarker.getLatLng();
          onPickRef.current?.(roundCoord(pos.lat), roundCoord(pos.lng));
        });

        map.on("click", (e: import("leaflet").LeafletMouseEvent) => {
          const { lat, lng } = e.latlng;
          pickerMarker.setLatLng([lat, lng]);
          onPickRef.current?.(roundCoord(lat), roundCoord(lng));
        });
      }

      resizeTimer = setTimeout(() => {
        if (active && mapRef.current) {
          mapRef.current.invalidateSize();
        }
      }, 120);

      setMapReady(true);
    }

    init();

    return () => {
      active = false;
      setMapReady(false);
      if (resizeTimer) clearTimeout(resizeTimer);
      pickerMarkerRef.current = null;
      layerGroupRef.current = null;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interactivePicker]);

  // Toggle Street / Satellite layers cleanly without destroying map
  useEffect(() => {
    const map = mapRef.current;
    const street = streetLayerRef.current;
    const satellite = satelliteLayerRef.current;
    if (!map || !street || !satellite) return;

    if (layerMode === "satellite") {
      if (map.hasLayer(street)) map.removeLayer(street);
      if (!map.hasLayer(satellite)) satellite.addTo(map);
    } else {
      if (map.hasLayer(satellite)) map.removeLayer(satellite);
      if (!map.hasLayer(street)) street.addTo(map);
    }
  }, [layerMode, mapReady]);

  // Sync external coordinate updates (search / GPS / paste) in picker mode without breaking zoom
  useEffect(() => {
    if (!mapReady || !interactivePicker) return;
    const map = mapRef.current;
    const picker = pickerMarkerRef.current;
    if (!map || !picker) return;

    const current = picker.getLatLng();
    const moved =
      Math.abs(current.lat - centerLat) > 0.000002 ||
      Math.abs(current.lng - centerLng) > 0.000002;
    if (moved) {
      picker.setLatLng([centerLat, centerLng]);
      map.setView([centerLat, centerLng], Math.max(map.getZoom(), zoom));
    }
  }, [centerLat, centerLng, zoom, interactivePicker, mapReady]);

  // Update markers & auto-fit bounds cleanly in view mode
  useEffect(() => {
    if (!mapReady || interactivePicker) return;
    const L = leafletRef.current;
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!L || !map || !group) return;

    group.clearLayers();
    const boundsPoints: [number, number][] = [];

    for (const m of markers) {
      const icon = L.divIcon({
        html: createPinSvg(m.isFree ? "#059669" : "#10b981"),
        className: "",
        iconSize: [28, 36],
        iconAnchor: [14, 36],
        popupAnchor: [0, -34],
      });
      const marker = L.marker([m.lat, m.lng], { icon }).addTo(group);
      const safeTitle = escapeHtml(m.title);
      const safeSub = escapeHtml(m.subtitle ?? "");
      const directionsUrl = getGoogleMapsDirectionsUrl(m.lat, m.lng);
      const linkHtml = m.href
        ? `<a href="${escapeHtml(m.href)}" style="color:#10b981;font-weight:600;text-decoration:underline;margin-right:10px;">View &amp; Book</a>`
        : "";
      const dirHtml = `<a href="${directionsUrl}" target="_blank" rel="noopener noreferrer" style="color:#0284c7;font-weight:600;text-decoration:underline;">Directions</a>`;

      marker.bindPopup(
        `<div style="min-width:160px"><strong>${safeTitle}</strong><br/><span style="font-size:12px;color:#475569">${safeSub}</span><div style="margin-top:6px;font-size:12px">${linkHtml}${dirHtml}</div></div>`
      );
      boundsPoints.push([m.lat, m.lng]);
    }

    if (userLocation) {
      const userMarker = L.circleMarker([userLocation.lat, userLocation.lng], {
        radius: 8,
        color: "#ffffff",
        fillColor: "#2563eb",
        fillOpacity: 1,
        weight: 3,
      }).addTo(group);
      userMarker.bindPopup("<strong>Your Current Location</strong>");
      boundsPoints.push([userLocation.lat, userLocation.lng]);
    }

    if (boundsPoints.length > 1) {
      map.fitBounds(L.latLngBounds(boundsPoints), {
        padding: [42, 42],
        maxZoom: 15,
      });
    } else if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], zoom);
    } else {
      map.setView([centerLat, centerLng], zoom);
    }
  }, [markers, userLocation, centerLat, centerLng, zoom, interactivePicker, mapReady]);

  return (
    <div className={`relative w-full rounded-2xl border border-border overflow-hidden bg-muted ${heightClass}`}>
      <div
        ref={containerRef}
        className="h-full w-full z-0"
        aria-label="Interactive venue map"
      />
      <div className="absolute top-2.5 right-2.5 z-[400] inline-flex rounded-lg border border-border bg-background/95 p-0.5 shadow-sm backdrop-blur">
        <button
          type="button"
          onClick={() => setLayerMode("street")}
          className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
            layerMode === "street"
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Street
        </button>
        <button
          type="button"
          onClick={() => setLayerMode("satellite")}
          className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
            layerMode === "satellite"
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Satellite
        </button>
      </div>
    </div>
  );
}
