import { describe, expect, it } from "vitest";
import { safeNextPath, signedInDestination } from "@/lib/redirect";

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

describe("signedInDestination (/login for a signed-in student)", () => {
  it("goes on through /callback to the requested page", () => {
    expect(signedInDestination({ source: "extension", next: "/profile/me" })).toBe("/callback?source=extension&next=%2Fprofile%2Fme");
    expect(signedInDestination({ next: "/groups?code=ab" })).toBe("/callback?source=web&next=%2Fgroups%3Fcode%3Dab");
  });
  it("never leaves the site", () => {
    for (const next of [undefined, "//evil.com", "https://evil.com", ["/a", "/b"]]) {
      expect(signedInDestination({ next })).toBe("/callback?source=web&next=%2Fprofile%2Fme");
    }
  });
  it("shows the form when the page was opened with an error", () => {
    expect(signedInDestination({ error: "auth" })).toBeNull();
    expect(signedInDestination({ error_code: "otp_expired", next: "/shop" })).toBeNull();
  });
});
