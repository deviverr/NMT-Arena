import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { sessionSubmissionSchema } from "@nmt-arena/shared";
import { parseZnoResult, subjectFromUrl } from "./detector";
import { parseTestPage } from "./testPage";

const fixture = (name: string) => readFileSync(join(__dirname, "__fixtures__", name), "utf8");
const load = (name: string) => {
  document.documentElement.innerHTML = `<head></head><body>${fixture(name)}</body>`;
  return document;
};

const cases = [
  { name: "math846", url: "https://zno.osvita.ua/mathematics/846/", subject: "math", total: 22, super: 1, points: [4, 32], nmt: null },
  { name: "eng850", url: "https://zno.osvita.ua/english/850/", subject: "english", total: 32, super: 5, points: [5, 32], nmt: 100 },
  { name: "ukr583", url: "https://zno.osvita.ua/ukrainian/583/", subject: "ukrainian", total: 30, super: 5, points: [10, 45], nmt: 115 }
] as const;

describe("parseZnoResult (real zno.osvita.ua result markup)", () => {
  for (const c of cases) {
    it(`parses ${c.name}`, () => {
      const result = parseZnoResult(load(`${c.name}-result.html`), c.url);
      expect(result).toEqual({
        score: c.super,
        total_questions: c.total,
        test_points: { score: c.points[0], max: c.points[1] },
        nmt_score: c.nmt,
        subject_slug: c.subject,
        test_key: new URL(c.url).pathname.replace(/^\/|\/$/g, "")
      });
      // must satisfy the API contract
      const payload = sessionSubmissionSchema.safeParse({
        attempt_id: "00000000-0000-4000-8000-000000000000",
        score: result!.score,
        total_questions: result!.total_questions,
        subject_slug: result!.subject_slug,
        signals: {}
      });
      expect(payload.success).toBe(true);
    });

    it(`does not see a result on the unfinished ${c.name} test page`, () => {
      expect(parseZnoResult(load(`${c.name}-test.html`), c.url)).toBeNull();
    });
  }

  it("falls back to per-card markers when the numbers list is missing", () => {
    const doc = load("eng850-result.html");
    doc.querySelector("#tasks-numbers")!.innerHTML = "";
    expect(parseZnoResult(doc, "https://zno.osvita.ua/english/850/")?.score).toBe(5);
  });

  it("ignores result markup outside #wrap and non-test URLs", () => {
    const doc = load("math846-result.html");
    expect(parseZnoResult(doc, "https://zno.osvita.ua/mathematics/")).toBeNull();
    const wrap = doc.querySelector("#wrap")!;
    const outside = doc.createElement("div");
    outside.append(...Array.from(wrap.childNodes));
    wrap.remove();
    doc.body.append(outside);
    expect(parseZnoResult(doc, "https://zno.osvita.ua/mathematics/846/")).toBeNull();
  });

  it("never fabricates time", () => {
    const result = parseZnoResult(load("math846-result.html"), "https://zno.osvita.ua/mathematics/846/");
    expect(result).not.toHaveProperty("time_spent_seconds");
    expect(result).not.toHaveProperty("client_time_spent_seconds");
  });
});

describe("parseTestPage", () => {
  for (const c of cases) {
    it(`reads question count and title for ${c.name}`, () => {
      const info = parseTestPage(load(`${c.name}-test.html`), c.url);
      expect(info?.question_count).toBe(c.total);
      expect(info?.title).toMatch(/НМТ|ЗНО/);
      expect(info?.test_key).toBe(new URL(c.url).pathname.replace(/^\/|\/$/g, ""));
    });
  }

  it("is null on result pages and non-test pages", () => {
    expect(parseTestPage(load("math846-result.html"), "https://zno.osvita.ua/mathematics/846/")).toBeNull();
    document.body.innerHTML = "<div id='wrap'><p>hello</p></div>";
    expect(parseTestPage(document, "https://zno.osvita.ua/mathematics/846/")).toBeNull();
  });
});

describe("subjectFromUrl", () => {
  it("maps sections via ZNO_SECTION_TO_SUBJECT", () => {
    expect(subjectFromUrl("https://zno.osvita.ua/history-of-ukraine/12/")).toBe("history");
    expect(subjectFromUrl("https://zno.osvita.ua/mathematics-profile/12/")).toBe("math");
    expect(subjectFromUrl("https://zno.osvita.ua/french/12/")).toBeUndefined();
  });
});
