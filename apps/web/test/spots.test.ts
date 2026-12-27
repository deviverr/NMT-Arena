import { describe, expect, it } from "vitest";
import { decodeSpotImage, googleUnit, isSpotPlace } from "@/lib/spots";

const env = { NEXT_PUBLIC_ADSENSE_CLIENT: "ca-pub-1234567890123456", ADSENSE_DISPLAY_SLOT: "1234567890" };

describe("googleUnit", () => {
  it("is offered only on pages with their own text", () => {
    expect(googleUnit("resources", env)).toEqual({ client: "ca-pub-1234567890123456", slot: "1234567890", test: false });
    expect(googleUnit("home", env)).not.toBeNull();
    expect(googleUnit("leaderboard", env)).toBeNull();
    expect(googleUnit("stats", env)).toBeNull();
  });
  it("is off until both numbers are set", () => {
    expect(googleUnit("home", { ...env, ADSENSE_DISPLAY_SLOT: "" })).toBeNull();
    expect(googleUnit("home", { ...env, NEXT_PUBLIC_ADSENSE_CLIENT: "" })).toBeNull();
    expect(googleUnit("home", { ...env, ADSENSE_DISPLAY_SLOT: "abc" })).toBeNull();
  });
});

describe("decodeSpotImage", () => {
  it("returns the bytes of an accepted image and nothing else", () => {
    expect(decodeSpotImage("data:image/png;base64,AAEC")).toEqual({ type: "image/png", bytes: Buffer.from([0, 1, 2]) });
    expect(decodeSpotImage("data:image/svg+xml;base64,AAEC")).toBeNull();
    expect(decodeSpotImage(null)).toBeNull();
  });
});

describe("isSpotPlace", () => {
  it("knows the places", () => {
    expect(isSpotPlace("home")).toBe(true);
    expect(isSpotPlace("login")).toBe(false);
    expect(isSpotPlace(null)).toBe(false);
  });
});
