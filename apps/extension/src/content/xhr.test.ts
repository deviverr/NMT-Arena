import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { extractResultMarkup, isXhrResultMessage, XHR_MESSAGE_SOURCE, XHR_MESSAGE_TYPE } from "../lib/xhr";
import { parseZnoResult, parseZnoXhrResult } from "./detector";

const fixture = (name: string) => readFileSync(join(__dirname, "__fixtures__", name), "utf8");

/** Rebuilds the JSON that zno.osvita.ua's /users/znotest/ returns from a saved result page. */
function responseFromResultFixture(name: string, extra: Record<string, unknown> = {}) {
  document.documentElement.innerHTML = `<head></head><body>${fixture(name)}</body>`;
  const list = document.querySelector("#tasks-numbers, .tasks-numbers")!.innerHTML;
  const quest = document.querySelector("#wrap")!.innerHTML;
  return JSON.stringify({ ok: "ok", result: { list, quest, ...extra }, result_id: 123 });
}

const message = (over: Record<string, unknown> = {}) => ({
  source: XHR_MESSAGE_SOURCE,
  type: XHR_MESSAGE_TYPE,
  path: "/users/znotest/",
  status: 200,
  responseText: "{}",
  ...over
});

describe("isXhrResultMessage (untrusted window message)", () => {
  it("accepts the tap's exact shape for both result endpoints", () => {
    expect(isXhrResultMessage(message())).toBe(true);
    expect(isXhrResultMessage(message({ path: "/users/znotest/tag/" }))).toBe(true);
  });

  it.each([
    ["null", null],
    ["string", "NMT_ARENA_RESULT_XHR"],
    ["beta shape (no source)", { type: XHR_MESSAGE_TYPE, url: "/users/znotest/", responseText: "{}" }],
    ["other path", message({ path: "/users/znotest/tema/" })],
    ["absolute url path", message({ path: "https://evil.example/users/znotest/" })],
    ["non-200", message({ status: 500 })],
    ["non-string body", message({ responseText: { ok: "ok" } })],
    ["empty body", message({ responseText: "" })],
    ["oversized body", message({ responseText: "x".repeat(4 * 1024 * 1024 + 1) })]
  ])("rejects %s", (_label, data) => {
    expect(isXhrResultMessage(data)).toBe(false);
  });
});

describe("extractResultMarkup", () => {
  it("ignores errors, save-for-later and temp-answer responses", () => {
    expect(extractResultMarkup("not json")).toBeNull();
    expect(extractResultMarkup(JSON.stringify({ ok: "no", error: "x" }))).toBeNull();
    expect(extractResultMarkup(JSON.stringify({ ok: "ok", answers: { 1: "a" } }))).toBeNull();
    expect(extractResultMarkup(JSON.stringify({ ok: "ok", result: { list: "", quest: "", savetemp: 1 } }))).toBeNull();
    expect(extractResultMarkup(JSON.stringify({ ok: "ok", result: { list: 1, quest: "" } }))).toBeNull();
  });
});

describe("parseZnoXhrResult (real result markup delivered via XHR)", () => {
  const cases = [
    { name: "math846", url: "https://zno.osvita.ua/mathematics/846/" },
    { name: "eng850", url: "https://zno.osvita.ua/english/850/" },
    { name: "ukr583", url: "https://zno.osvita.ua/ukrainian/583/" }
  ];
  for (const c of cases) {
    it(`matches the DOM parser for ${c.name}`, () => {
      const text = responseFromResultFixture(`${c.name}-result.html`);
      const fromDom = parseZnoResult(document, c.url);
      document.body.innerHTML = ""; // XHR path must not depend on the live DOM
      const fromXhr = parseZnoXhrResult(text, c.url);
      expect(fromDom).not.toBeNull();
      expect(fromXhr).toEqual(fromDom);
    });
  }

  it("returns null for save-for-later responses", () => {
    const text = responseFromResultFixture("eng850-result.html", { savetemp: "t850" });
    expect(parseZnoXhrResult(text, "https://zno.osvita.ua/english/850/")).toBeNull();
  });

  it("does not execute scripts embedded in the response", () => {
    const w = window as unknown as { __pwned?: boolean };
    const text = JSON.stringify({
      ok: "ok",
      result: { list: "<img src=x onerror='window.__pwned=true'>", quest: "<script>window.__pwned=true</script>" }
    });
    expect(parseZnoXhrResult(text, "https://zno.osvita.ua/english/850/")).toBeNull();
    expect(w.__pwned).toBeUndefined();
  });
});
