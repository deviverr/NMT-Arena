import { afterEach, describe, expect, it, vi } from "vitest";
import { getRequestOrigin } from "@/lib/site-url";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("getRequestOrigin", () => {
  it("uses SITE_URL and ignores forwarded host headers", () => {
    vi.stubEnv("SITE_URL", "https://nmt-arena.fun/");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
    const req = new Request("http://0.0.0.0:3000/callback", { headers: { "x-forwarded-host": "evil.com", host: "evil.com" } });
    expect(getRequestOrigin(req)).toBe("https://nmt-arena.fun");
  });
  it("throws in production without SITE_URL", () => {
    vi.stubEnv("SITE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
    vi.stubEnv("NODE_ENV", "production");
    expect(() => getRequestOrigin(new Request("http://x/"))).toThrow();
  });
  it("dev fallback never trusts X-Forwarded-Host", () => {
    vi.stubEnv("SITE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
    vi.stubEnv("NODE_ENV", "development");
    const req = new Request("http://localhost:3100/callback", { headers: { "x-forwarded-host": "evil.com", host: "localhost:3100" } });
    expect(getRequestOrigin(req)).toBe("http://localhost:3100");
  });
});
