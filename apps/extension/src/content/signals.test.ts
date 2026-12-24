import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { integritySignalsSchema } from "@nmt-arena/shared";
import { SignalTracker } from "./signals";
import { closeSpan, focusChanged, initFairPlay, noteTabUrl } from "../lib/fairplay";

const fixture = (name: string) => readFileSync(join(__dirname, "__fixtures__", name), "utf8");

function setup() {
  document.documentElement.innerHTML = `<head></head><body>${fixture("math846-test.html")}</body>`;
  let now = 1_000_000;
  const events: string[] = [];
  const tracker = new SignalTracker(document, window, (k) => events.push(k), () => now);
  tracker.start();
  return { tracker, events, advance: (ms: number) => (now += ms) };
}

function answer(question: number) {
  const radio = document.querySelector<HTMLInputElement>(`#q${question} input.q-radio`)!;
  radio.checked = true;
  radio.dispatchEvent(new Event("change", { bubbles: true }));
}

let visibility: DocumentVisibilityState = "visible";
Object.defineProperty(document, "visibilityState", { configurable: true, get: () => visibility });

describe("SignalTracker", () => {
  let current: SignalTracker | null = null;
  afterEach(() => {
    current?.stop();
    visibility = "visible";
  });

  it("tracks hidden/blur time, paste/copy and answer events on the real test DOM", () => {
    const { tracker, events, advance } = setup();
    current = tracker;
    answer(1);

    visibility = "hidden";
    document.dispatchEvent(new Event("visibilitychange"));
    advance(5000);
    visibility = "visible";
    document.dispatchEvent(new Event("visibilitychange"));

    window.dispatchEvent(new Event("blur"));
    advance(2000);
    window.dispatchEvent(new Event("focus"));

    document.dispatchEvent(new Event("paste"));
    document.dispatchEvent(new Event("copy"));

    advance(1500);
    answer(1);
    advance(3000);
    const text = document.querySelector<HTMLInputElement>("#wrap .task-card input.inptext")!;
    const q = Number(text.closest(".task-card")!.id.slice(1));
    text.value = "42";
    text.dispatchEvent(new Event("change", { bubbles: true }));

    const snap = tracker.snapshot();
    expect(snap).toMatchObject({
      hidden_count: 1,
      hidden_ms: 5000,
      blur_count: 1,
      blur_ms: 2000,
      paste_count: 1,
      copy_count: 1,
      answer_events: [
        { at: 0, question: 1 },
        { at: 8500, question: 1 },
        { at: 11500, question: q }
      ]
    });
    expect(events).toEqual(expect.arrayContaining(["hidden", "return", "blur", "paste", "copy", "answer"]));
    expect(integritySignalsSchema.safeParse(snap).success).toBe(true);
  });

  it("counts time away only from the first answer", () => {
    const { tracker, advance } = setup();
    current = tracker;
    visibility = "hidden";
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("blur"));
    document.dispatchEvent(new Event("paste"));
    advance(600_000);
    visibility = "visible";
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("focus"));
    answer(1);
    expect(tracker.snapshot()).toMatchObject({ hidden_count: 0, hidden_ms: 0, blur_count: 0, blur_ms: 0, paste_count: 1 });

    visibility = "hidden";
    document.dispatchEvent(new Event("visibilitychange"));
    advance(4000);
    answer(1); // later answers never reset anything
    expect(tracker.snapshot()).toMatchObject({ hidden_count: 1, hidden_ms: 4000 });
  });

  it("keeps counting when the page is hidden at the first answer", () => {
    visibility = "hidden";
    const { tracker, advance } = setup();
    current = tracker;
    window.dispatchEvent(new Event("blur"));
    advance(600_000);
    answer(1);
    advance(3000);
    expect(tracker.snapshot()).toMatchObject({ hidden_count: 1, hidden_ms: 3000, blur_count: 1, blur_ms: 3000 });
  });

  it("ignores changes outside test cards", () => {
    const { tracker } = setup();
    current = tracker;
    const input = document.createElement("input");
    document.body.append(input);
    input.dispatchEvent(new Event("change", { bubbles: true }));
    expect(tracker.snapshot().answer_events).toEqual([]);
  });

  it("detects AI extension DOM markers", () => {
    const { tracker, events } = setup();
    current = tracker;
    const el = document.createElement("div");
    el.id = "monica-content-root";
    document.body.append(el);
    tracker.scanMarkers();
    expect(tracker.snapshot().ai_extension_markers).toEqual(["monica"]);
    expect(events).toContain("ai-extension");
  });
});

describe("fair-play reducer", () => {
  it("counts AI tab switches and time on AI tabs", () => {
    let s = initFairPlay(["https://zno.osvita.ua/mathematics/846/", "https://chatgpt.com/c/1", undefined]);
    expect(s.ai_tabs_open).toEqual(["chatgpt"]);
    s = focusChanged(s, "https://gemini.google.com/app", 1000);
    s = focusChanged(s, "https://claude.ai/new", 2000); // AI → AI: same span
    s = focusChanged(s, "https://zno.osvita.ua/mathematics/846/", 7000);
    s = focusChanged(s, "https://www.perplexity.ai/", 10_000);
    s = closeSpan(s, 10_500);
    s = noteTabUrl(s, "https://chat.deepseek.com/");
    expect(s).toEqual({
      ai_tabs_open: ["chatgpt", "gemini", "claude", "perplexity", "deepseek"],
      ai_tab_switches: 2,
      ai_tab_ms: 6500,
      ai_active_since: null
    });
  });
});
