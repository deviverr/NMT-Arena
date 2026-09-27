import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseZnoResult } from "./detector";
import { looksLikeTestPage, parseTestPage } from "./testPage";

/**
 * Real pages saved from zno.osvita.ua by the beta team (repo root templates/). The "saved from url"
 * comment gives the original URL.
 */
const dir = join(__dirname, "..", "..", "..", "..", "templates");
const pages = existsSync(dir)
  ? readdirSync(dir)
      .filter((f) => f.endsWith(".html"))
      .map((file) => {
        const html = readFileSync(join(dir, file), "utf8");
        const url = html.match(/saved from url=\(\d+\)(\S+)/)?.[1]?.replace(/#.*$/, "") ?? "";
        return { file, html, url };
      })
  : [];

const load = (html: string) => {
  // Strip scripts: jsdom must not try to run the site's JS.
  const body = html.replace(/<script[\s\S]*?<\/script>/gi, "");
  document.documentElement.innerHTML = body.replace(/^[\s\S]*?<html[^>]*>/i, "").replace(/<\/html>[\s\S]*$/i, "");
  return document;
};

describe.skipIf(pages.length === 0)("templates/ (saved zno.osvita.ua pages)", () => {
  it("has all four saved pages with source URLs", () => {
    expect(pages).toHaveLength(4);
    for (const p of pages) expect(p.url).toMatch(/^https:\/\/zno\.osvita\.ua\//);
  });

  it("parses the saved 2018 trial-test result page (all answers wrong) with the strict parser", () => {
    const page = pages.find((p) => /\/ukrainian\/281\/$/.test(p.url))!;
    const doc = load(page.html);
    // The beta heuristic reported this page as "0 з 104" (raw points as question count); the strict
    // parser counts questions (58) and fully-correct answers (0).
    expect(parseZnoResult(doc, page.url)).toEqual({
      score: 0,
      total_questions: 58,
      test_points: { score: 0, max: 104 },
      nmt_score: null,
      subject_slug: "ukrainian",
      test_key: "ukrainian/281"
    });
    expect(parseTestPage(doc, page.url)).toBeNull(); // result page, not an in-progress test
  });

  it("does not see a result on topic/list pages that were not finished", () => {
    for (const p of pages.filter((x) => !/\/\d+\/$/.test(x.url))) expect(parseZnoResult(load(p.html), p.url)).toBeNull();
  });

  it("topic (tag-…) and list pages are countable tests with stable keys", () => {
    const others = pages.filter((p) => !/\/\d+\/$/.test(p.url));
    expect(others).toHaveLength(3);
    for (const p of others) {
      const doc = load(p.html);
      expect(looksLikeTestPage(doc)).toBe(true);
      const parsed = parseTestPage(doc, p.url);
      expect(parsed).not.toBeNull();
      expect(parsed!.test_key).toMatch(/^[a-z-]+\/(tag-|list|all-)/);
    }
  });
});
