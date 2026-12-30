export interface ParsedCoordinates {
  lat: number;
  lng: number;
}

export function roundCoord(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}

export function isValidLatLng(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/**
 * Parses coordinates from raw "lat, lng" text or Google Maps / OpenStreetMap URLs
 * (e.g. ".../@10.5276,76.2144,17z", "?q=10.5276,76.2144", "!3d10.5276!4d76.2144").
 */
export function parseCoordinatesInput(input: string): ParsedCoordinates | null {
  const text = input.trim();
  if (!text) return null;

  // Google Maps embedded !3d<lat>!4d<lng>
  const d3d4 = text.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/i);
  if (d3d4) {
    const lat = Number(d3d4[1]);
    const lng = Number(d3d4[2]);
    if (isValidLatLng(lat, lng)) {
      return { lat: roundCoord(lat), lng: roundCoord(lng) };
    }
  }

  // Google Maps @lat,lng or q=lat,lng or ll=lat,lng
  const urlPair = text.match(
    /(?:@|[?&](?:q|query|ll|center)=)(-?\d{1,2}(?:\.\d+)?),\s*(-?\d{1,3}(?:\.\d+)?)/i
  );
  if (urlPair) {
    const lat = Number(urlPair[1]);
    const lng = Number(urlPair[2]);
    if (isValidLatLng(lat, lng)) {
      return { lat: roundCoord(lat), lng: roundCoord(lng) };
    }
  }

  // Plain "lat, lng" or "lat lng"
  const plainPair = text.match(
    /^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/
  );
  if (plainPair) {
    const lat = Number(plainPair[1]);
    const lng = Number(plainPair[2]);
    if (isValidLatLng(lat, lng)) {
      return { lat: roundCoord(lat), lng: roundCoord(lng) };
    }
  }

  return null;
}

export function getGoogleMapsDirectionsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${roundCoord(lat)},${roundCoord(lng)}`;
}
