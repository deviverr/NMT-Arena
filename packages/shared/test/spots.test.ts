import { describe, expect, it } from "vitest";
import { adminSpotSchema } from "../src/schemas";

const spot = { title: "Банер", url: "https://example.com/a?b=1", places: ["home"], is_active: true, starts_at: "2026-12-27T00:00:00.000Z", ends_at: null };
const ok = (change: object) => adminSpotSchema.safeParse({ ...spot, ...change }).success;

describe("adminSpotSchema", () => {
  it("accepts https links and pages of the site", () => {
    for (const url of ["https://example.com/a?b=1", "/", "/install", "/resources/dates-2027#status"]) expect(ok({ url }), url).toBe(true);
  });
  it("rejects links that run code or quietly leave the site", () => {
    for (const url of ["javascript:alert(1)", "http://example.com", "//example.com", "/\\example.com", "/\texample.com", "https://", "data:text/html,x"]) {
      expect(ok({ url }), JSON.stringify(url)).toBe(false);
    }
  });
  it("accepts only png, jpeg and webp images", () => {
    expect(ok({ image: "data:image/webp;base64,AAAA" })).toBe(true);
    expect(ok({ image: null })).toBe(true);
    expect(ok({ image: "data:image/svg+xml;base64,AAAA" })).toBe(false);
    expect(ok({ image: 'data:image/png;base64,AA"onload' })).toBe(false);
  });
  it("needs a known place and an end after the start", () => {
    expect(ok({ places: [] })).toBe(false);
    expect(ok({ places: ["login"] })).toBe(false);
    expect(ok({ ends_at: "2026-12-26T00:00:00.000Z" })).toBe(false);
    expect(ok({ ends_at: "2026-12-28T00:00:00.000Z" })).toBe(true);
  });
});
