import { describe, it, expect } from "vitest";
import {
  getGoogleMapsDirectionsUrl,
  isValidLatLng,
  parseCoordinatesInput,
  roundCoord,
} from "@/lib/geo";

describe("Geo Coordinates & Google Maps URL Parser", () => {
  it("parses plain lat, lng strings with 6-decimal precision", () => {
    expect(parseCoordinatesInput("10.5276418, 76.2144342")).toEqual({
      lat: 10.527642,
      lng: 76.214434,
    });
    expect(parseCoordinatesInput("9.9312 76.2673")).toEqual({
      lat: 9.9312,
      lng: 76.2673,
    });
  });

  it("parses coordinates from Google Maps @lat,lng and !3d!4d URLs", () => {
    const fromAt = parseCoordinatesInput(
      "https://www.google.com/maps/place/Thrissur/@10.527641,76.214434,17z/data=!3m1!4b1"
    );
    expect(fromAt).toEqual({ lat: 10.527641, lng: 76.214434 });

    const from3d4d = parseCoordinatesInput(
      "https://www.google.com/maps/place/Turf/@9.9816,76.2999,15z/data=!3d9.981635!4d76.299884"
    );
    expect(from3d4d).toEqual({ lat: 9.981635, lng: 76.299884 });

    const fromQuery = parseCoordinatesInput(
      "https://maps.google.com/?q=12.971599,77.594566"
    );
    expect(fromQuery).toEqual({ lat: 12.971599, lng: 77.594566 });
  });

  it("rejects out-of-range coordinates and builds directions URL", () => {
    expect(parseCoordinatesInput("95.0, 76.0")).toBeNull();
    expect(parseCoordinatesInput("not coordinates")).toBeNull();
    expect(isValidLatLng(91, 0)).toBe(false);
    expect(roundCoord(12.9715987)).toBe(12.971599);
    expect(getGoogleMapsDirectionsUrl(10.527641, 76.214434)).toBe(
      "https://www.google.com/maps/dir/?api=1&destination=10.527641,76.214434"
    );
  });
});
