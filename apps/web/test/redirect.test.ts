import { describe, expect, it } from "vitest";
import { safeNextPath } from "@/lib/redirect";

describe("safeNextPath", () => {
  it("keeps same-origin relative paths", () => {
    expect(safeNextPath("/leaderboard?period=week#top")).toBe("/leaderboard?period=week#top");
    expect(safeNextPath("/groups/abc")).toBe("/groups/abc");
  });
  it("falls back for anything else", () => {
    for (const bad of [null, "", "leaderboard", "//evil.com", "/\\evil.com", "https://evil.com", "javascript:alert(1)", "/\u0000x", "/a\\b"]) {
      expect(safeNextPath(bad)).toBe("/profile/me");
    }
  });
  it("uses custom fallback", () => {
    expect(safeNextPath("//x", "/")).toBe("/");
  });
});

describe("safeRelativePath (auth callback open-redirect guard)", () => {
  it("blocks the audit payloads", async () => {
    const { safeRelativePath } = await import("@/lib/redirect");
    for (const bad of ["/\\evil.com", "/\\/evil.com", "//evil.com/%2f..", "/%5Cevil.com".replace("%5C", "\\"), "\\\\evil.com", "/\t/evil.com", " https://evil.com"]) {
      expect(safeRelativePath(bad)).toBe("/profile/me");
    }
    expect(safeRelativePath("/groups?code=ABC")).toBe("/groups?code=ABC");
  });
});
