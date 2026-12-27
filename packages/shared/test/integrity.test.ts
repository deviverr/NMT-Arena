import { describe, expect, it } from "vitest";
import { INTEGRITY_MESSAGES_UA, integrityMessage, integritySignalsSchema, matchAiUrl, scoreIntegrity } from "../src/integrity";
import { isDynamicTestKey, parseTestKey, testKeyToUrl, ZNO_SECTION_TO_SUBJECT } from "../src/schemas";

const ctx = { totalQuestions: 30, serverSeconds: 1500, minSeconds: 300, scorePercent: 70 };
const answers = Array.from({ length: 30 }, (_, i) => ({ at: i * 45_000, question: i }));

describe("scoreIntegrity", () => {
  it("clean session keeps full XP", () => {
    const v = scoreIntegrity(integritySignalsSchema.parse({ answer_events: answers }), ctx);
    expect(v.status).toBe("clean");
    expect(v.multiplier).toBe(1);
    expect(v.sanction).toBe(false);
  });

  it("switching to an AI tab voids the session and sanctions", () => {
    const v = scoreIntegrity(integritySignalsSchema.parse({ answer_events: answers, fair_play: true, ai_tab_switches: 2, ai_tab_ms: 40_000 }), ctx);
    expect(v.status).toBe("voided");
    expect(v.sanction).toBe(true);
    expect(v.review).toBe(true);
  });

  it("moderate time away halves XP", () => {
    const v = scoreIntegrity(integritySignalsSchema.parse({ answer_events: answers, hidden_count: 3, hidden_ms: 300_000 }), ctx);
    expect(v.status).toBe("reduced");
    expect(v.multiplier).toBe(0.5);
  });

  it("too fast voids", () => {
    const v = scoreIntegrity(integritySignalsSchema.parse({ answer_events: [] }), { ...ctx, serverSeconds: 60, scorePercent: 100 });
    expect(v.status).toBe("voided");
  });
});

describe("integrityMessage", () => {
  it("names speed when a fast test was the only problem", () => {
    const v = scoreIntegrity(integritySignalsSchema.parse({ answer_events: answers.slice(0, 14) }), { ...ctx, serverSeconds: 231, minSeconds: 440, scorePercent: 64 });
    expect(v.status).toBe("reduced");
    expect(integrityMessage(v.status, v.reasons)).toContain("занадто швидко");
  });
  it("keeps the usual text otherwise", () => {
    expect(integrityMessage("reduced", ["too_fast", "time_away"])).toBe(INTEGRITY_MESSAGES_UA.reduced);
    expect(integrityMessage("reduced", ["time_away"])).toBe(INTEGRITY_MESSAGES_UA.reduced);
    expect(integrityMessage("voided", ["too_fast"])).toBe(INTEGRITY_MESSAGES_UA.voided);
    expect(integrityMessage("clean")).toBe(INTEGRITY_MESSAGES_UA.clean);
  });
});

describe("matchAiUrl", () => {
  it("matches AI hosts with www and path prefixes", () => {
    expect(matchAiUrl("https://www.chatgpt.com/c/123")).toBe("chatgpt");
    expect(matchAiUrl("https://platform.openai.com/playground")).toBe("openai-playground");
    expect(matchAiUrl("https://platform.openai.com/docs")).toBeNull();
    expect(matchAiUrl("https://zno.osvita.ua/")).toBeNull();
    expect(matchAiUrl("chrome://newtab")).toBeNull();
  });
});

describe("parseTestKey", () => {
  it("parses zno.osvita.ua test urls", () => {
    expect(parseTestKey("https://zno.osvita.ua/mathematics/846/")?.key).toBe("mathematics/846");
    expect(parseTestKey("https://zno.osvita.ua/mathematics/")).toBeNull();
    expect(parseTestKey("https://evil.example/mathematics/846/")).toBeNull();
  });
});

describe("parseTestKey: topic / list tests (templates/)", () => {
  it("parses tag topic tests", () => {
    const p = parseTestKey("https://zno.osvita.ua/ukraine-history/tag-vstup_do_istoriyi_ukrayini/");
    expect(p?.key).toBe("ukraine-history/tag-vstup_do_istoriyi_ukrayini");
    expect(p?.kind).toBe("tag");
    expect(ZNO_SECTION_TO_SUBJECT[p!.section]).toBe("history");
    expect(parseTestKey("https://zno.osvita.ua/ukraine-history/tag-stanovlennya_ukrayini_yak_nezalezhnoyi_derzhavi/")?.key)
      .toBe("ukraine-history/tag-stanovlennya_ukrayini_yak_nezalezhnoyi_derzhavi");
  });
  it("parses list and paged all-questions pages", () => {
    expect(parseTestKey("https://zno.osvita.ua/ukrainian/list.html")?.key).toBe("ukrainian/list");
    expect(parseTestKey("https://zno.osvita.ua/ukrainian/all/15/")?.key).toBe("ukrainian/all-15");
  });
  it("keeps numbered tests (with query / result subpaths)", () => {
    expect(parseTestKey("https://zno.osvita.ua/ukrainian/281/?1780244743")?.key).toBe("ukrainian/281");
    expect(parseTestKey("https://zno.osvita.ua/ukrainian/583/")?.kind).toBe("test");
  });
  it("rejects non-test pages", () => {
    for (const bad of ["https://zno.osvita.ua/comtests.html", "https://zno.osvita.ua/ukraine-history/tema.html", "https://zno.osvita.ua/users/znotest/tema/", "https://zno.osvita.ua/ukrainian/", "https://zno.osvita.ua.evil.com/ukrainian/list.html"]) {
      expect(parseTestKey(bad)).toBeNull();
    }
  });
  it("dynamic keys and canonical urls round-trip", () => {
    for (const url of ["https://zno.osvita.ua/ukrainian/list.html", "https://zno.osvita.ua/ukrainian/all/15/", "https://zno.osvita.ua/ukraine-history/tag-vstup_do_istoriyi_ukrayini/", "https://zno.osvita.ua/mathematics/846/"]) {
      const key = parseTestKey(url)!.key;
      expect(testKeyToUrl(key)).toBe(url);
      expect(parseTestKey(testKeyToUrl(key))?.key).toBe(key);
    }
    expect(isDynamicTestKey("ukrainian/list")).toBe(true);
    expect(isDynamicTestKey("mathematics/846")).toBe(false);
  });
});
