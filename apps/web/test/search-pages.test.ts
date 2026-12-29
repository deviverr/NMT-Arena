import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import sitemap from "../app/sitemap";
import robots from "../app/robots";

const paths = sitemap().map((entry) => new URL(entry.url).pathname);

describe("what search engines are offered", () => {
  it("lists the public text pages", () => {
    for (const path of ["/", "/resources", "/resources/what-is-nmt", "/install", "/faq"]) expect(paths).toContain(path);
  });

  it("never lists people, their groups, friends or duels", () => {
    expect(paths.filter((path) => /^\/(profile|groups|friends|duels)/.test(path))).toEqual([]);
  });

  it("asks not to index those pages, and leaves them readable so that the request is seen", () => {
    for (const page of ["profile/[username]", "groups", "groups/[id]", "friends", "duels"]) {
      expect(readFileSync(join(__dirname, "../app", page, "page.tsx"), "utf8"), page).toMatch(/index: false/);
    }
    const blocked = [robots().rules].flat().flatMap((rule) => rule.disallow ?? []);
    for (const path of blocked) expect("/profile/some-pupil".startsWith(path)).toBe(false);
  });

  it("gives every listed page its own address instead of the home page's", () => {
    expect(readFileSync(join(__dirname, "../app/layout.tsx"), "utf8")).not.toMatch(/canonical: "/);
    for (const path of paths.filter((path) => !/^\/(resources|leaderboard)\/./.test(path))) {
      expect(readFileSync(join(__dirname, "../app", path, "page.tsx"), "utf8"), path).toContain(`canonical: "${path}"`);
    }
  });
});
