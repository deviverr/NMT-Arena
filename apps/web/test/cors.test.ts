import { describe, expect, it } from "vitest";
import { isAllowedCorsOrigin } from "@/lib/cors";

const site = "https://nmt-arena.fun";

describe("isAllowedCorsOrigin", () => {
  it("allows extension origins", () => {
    expect(isAllowedCorsOrigin("chrome-extension://abcdefghijklmnop", site)).toBe(true);
    expect(isAllowedCorsOrigin("moz-extension://1234-5678", site)).toBe(true);
    expect(isAllowedCorsOrigin("safari-web-extension://ABCD", site)).toBe(true);
  });
  it("allows our own site", () => {
    expect(isAllowedCorsOrigin(site, site)).toBe(true);
  });
  it("rejects the test site and lookalikes", () => {
    expect(isAllowedCorsOrigin("https://zno.osvita.ua", site)).toBe(false);
    expect(isAllowedCorsOrigin("https://nmt-arena.fun.evil.com", site)).toBe(false);
    expect(isAllowedCorsOrigin("http://nmt-arena.fun", site)).toBe(false);
    expect(isAllowedCorsOrigin("chrome-extension://", site)).toBe(false);
    expect(isAllowedCorsOrigin("null", site)).toBe(false);
    expect(isAllowedCorsOrigin(null, site)).toBe(false);
  });
});
