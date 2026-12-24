import { readFileSync } from "node:fs";
import { join } from "node:path";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import { sessionSubmissionSchema } from "@nmt-arena/shared";
import { TRACKER_PAGE_JS, TRACKER_XHR_JS } from "../src/trainer/generated/bundles";
import { isTrainerUrl, parsePageMessage, type PageMessage } from "../src/trainer/protocol";
import { awayEnd, awayRestart, awayStart, emptyAway, mergeAppSignals } from "../src/trainer/signals";

// Real zno.osvita.ua markup, shared with the extension's detector tests.
const fixture = (name: string) => readFileSync(join(__dirname, "../../extension/src/content/__fixtures__", name), "utf8");

function page(url: string, html: string) {
  const dom = new JSDOM(`<!doctype html><html><head></head><body>${html}</body></html>`, { url, runScripts: "outside-only", pretendToBeVisual: true });
  const messages: PageMessage[] = [];
  (dom.window as unknown as { ReactNativeWebView: { postMessage(s: string): void } }).ReactNativeWebView = {
    postMessage: (raw: string) => {
      const m = parsePageMessage(raw);
      if (m) messages.push(m);
    }
  };
  return { dom, messages };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("injected trainer tracker (bundled)", () => {
  it("reports a supported test page", async () => {
    const { dom, messages } = page("https://zno.osvita.ua/mathematics/846/", fixture("math846-test.html"));
    dom.window.eval(TRACKER_XHR_JS);
    dom.window.eval(TRACKER_PAGE_JS);
    await sleep(50);
    const first = messages[0];
    expect(first?.type).toBe("page");
    expect(first && first.type === "page" && first.test?.test_key).toBe("mathematics/846");
    expect(first && first.type === "page" && first.test?.question_count).toBe(22);
  });

  it("does not double-install on re-injection", async () => {
    const { dom, messages } = page("https://zno.osvita.ua/mathematics/846/", fixture("math846-test.html"));
    dom.window.eval(TRACKER_PAGE_JS);
    dom.window.eval(TRACKER_PAGE_JS);
    await sleep(50);
    expect(messages.filter((m) => m.type === "page")).toHaveLength(1);
  });

  it("detects the finished test from the live DOM and posts a valid result", async () => {
    const { dom, messages } = page("https://zno.osvita.ua/mathematics/846/", fixture("math846-test.html"));
    dom.window.eval(TRACKER_PAGE_JS);
    await sleep(50);
    const doc = dom.window.document;
    // Simulate znoscript's resultExit(): replace the task list and #wrap children.
    const result = new JSDOM(`<body>${fixture("math846-result.html")}</body>`).window.document;
    const numbers = doc.querySelector(".tasks-numbers, #tasks-numbers");
    const resultNumbers = result.querySelector(".tasks-numbers, #tasks-numbers");
    if (numbers && resultNumbers) numbers.innerHTML = resultNumbers.innerHTML;
    else if (resultNumbers) doc.body.prepend(doc.importNode(resultNumbers, true));
    doc.querySelector("#wrap")!.innerHTML = result.querySelector("#wrap")!.innerHTML;
    await sleep(700);
    const done = messages.find((m) => m.type === "result");
    expect(done && done.type === "result" && done.result).toMatchObject({ score: 1, total_questions: 22, subject_slug: "math" });
    const payload = sessionSubmissionSchema.safeParse({
      attempt_id: "00000000-0000-4000-8000-000000000000",
      score: done && done.type === "result" ? done.result.score : -1,
      total_questions: 22,
      signals: done && done.type === "result" ? done.signals : {}
    });
    expect(payload.success).toBe(true);
  });

  it("ignores non-test pages", async () => {
    const { dom, messages } = page("https://zno.osvita.ua/", "<div id='content'>Головна</div>");
    dom.window.eval(TRACKER_PAGE_JS);
    await sleep(50);
    expect(messages[0]).toMatchObject({ type: "page", test: null, looksLikeTest: false });
  });
});

describe("page message validation", () => {
  it("rejects forged or malformed messages", () => {
    expect(parsePageMessage("not json")).toBeNull();
    expect(parsePageMessage(JSON.stringify({ v: 1, type: "result", url: "x", result: { score: 50, total_questions: 10 }, signals: {} }))).toBeNull();
    expect(parsePageMessage(JSON.stringify({ v: 2, type: "page" }))).toBeNull();
    expect(parsePageMessage(JSON.stringify({ v: 1, type: "signal", kind: "steal" }))).toBeNull();
  });

  it("allows only zno.osvita.ua over https in the trainer", () => {
    expect(isTrainerUrl("https://zno.osvita.ua/english/850/")).toBe(true);
    expect(isTrainerUrl("http://zno.osvita.ua/")).toBe(false);
    expect(isTrainerUrl("https://chatgpt.com/")).toBe(false);
    expect(isTrainerUrl("https://zno.osvita.ua.evil.com/")).toBe(false);
  });
});

describe("app background signals", () => {
  it("counts time away from the app and merges with max()", () => {
    let away = emptyAway();
    away = awayStart(away, 1000);
    away = awayStart(away, 1500); // duplicate background event ignored
    away = awayEnd(away, 4000);
    away = awayStart(away, 10_000);
    const merged = mergeAppSignals({ hidden_count: 1, hidden_ms: 2500, blur_count: 0, blur_ms: 0, paste_count: 0, copy_count: 0, answer_events: [], ai_extension_markers: [] }, away, 12_000);
    expect(merged.hidden_count).toBe(2);
    expect(merged.hidden_ms).toBe(5000);
  });

  it("restarts at the first answer, still counting if the app is in the background", () => {
    const closed = awayEnd(awayStart(emptyAway(), 1000), 600_000);
    expect(awayRestart(closed, 700_000)).toEqual(emptyAway());
    const open = awayRestart(awayStart(closed, 650_000), 700_000);
    expect(awayEnd(open, 703_000)).toEqual({ count: 1, ms: 3000, since: null });
  });
});
