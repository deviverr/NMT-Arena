import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import type { AttemptStartReply, Message, SubmitReply } from "../lib/messages";
import { runZnoContent } from "./controller";

const fixture = (name: string) => readFileSync(join(__dirname, "__fixtures__", name), "utf8");
const ATTEMPT = "33333333-3333-4333-8333-333333333333";
const RESULT = {
  xp_earned: 80,
  new_total_xp: 1280,
  rank: "Учень",
  streak: 4,
  badges_earned: [],
  daily_challenge: { won: false, xp: 0, first: false },
  integrity: { status: "clean", score: 100, message: "Чесна гра", sanction_until: null }
};

let submitReply: SubmitReply;
let startReply: AttemptStartReply | null = null;
const send = vi.fn(async (message: Message) => {
  if (message.type === "attempt:start") return startReply ?? { ok: true, attempt_id: ATTEMPT, started_at: Date.now() };
  return message.type === "attempt:submit" ? submitReply : null;
});
vi.mock("../lib/runtime", () => ({ send: (message: Message) => send(message) }));

const submits = () => send.mock.calls.filter(([m]) => m.type === "attempt:submit").length;

/** Opens a test page, finishes the test and returns the HUD's shadow root. */
async function finishTest(beforeFinish?: (root: ShadowRoot) => Promise<void>) {
  let root: ShadowRoot | null = null;
  const original = Element.prototype.attachShadow;
  vi.spyOn(Element.prototype, "attachShadow").mockImplementation(function (this: Element, init: ShadowRootInit) {
    root = original.call(this, init);
    return root;
  });
  document.body.innerHTML = fixture("math846-test.html");
  const win = Object.create(window, { location: { value: new URL("https://zno.osvita.ua/mathematics/846/") } }) as Window;
  for (const name of ["addEventListener", "removeEventListener", "requestAnimationFrame"] as const) {
    Object.defineProperty(win, name, { value: (window[name] as (...args: unknown[]) => unknown).bind(window) });
  }
  runZnoContent(document, win);
  await vi.advanceTimersByTimeAsync(0);
  await beforeFinish?.(root as unknown as ShadowRoot);
  const done = new DOMParser().parseFromString(`<body>${fixture("math846-result.html")}</body>`, "text/html");
  const numbers = ".tasks-numbers, #tasks-numbers";
  document.querySelector(numbers)!.innerHTML = done.querySelector(numbers)!.innerHTML;
  document.querySelector("#wrap")!.innerHTML = done.querySelector("#wrap")!.innerHTML;
  await vi.advanceTimersByTimeAsync(600);
  return root as unknown as ShadowRoot;
}

describe("sending the result from the test page", () => {
  beforeEach(() => {
    fakeBrowser.reset();
    send.mockClear();
    startReply = null;
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("asks to accept the rules and starts the attempt when the student comes back", async () => {
    startReply = { ok: false, reason: "terms" };
    submitReply = { ok: true, result: RESULT } as SubmitReply;
    const root = await finishTest(async (hud) => {
      expect(hud.querySelector(".wrap")?.classList.contains("collapsed")).toBe(false);
      expect(hud.querySelector(".msg")?.textContent).toContain("Прийми правила");
      hud.querySelector<HTMLButtonElement>(".btn")!.click();
      expect(send).toHaveBeenLastCalledWith({ type: "welcome:open" });
      startReply = null;
      document.dispatchEvent(new Event("visibilitychange"));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(submits()).toBe(1);
    expect(root.querySelector(".toast")?.textContent).toContain("+80 XP");
  });

  it("does not start an attempt deep into a test, which would look like cheating", async () => {
    startReply = { ok: false, reason: "terms" };
    const root = await finishTest(async (hud) => {
      document.querySelector("#wrap .task-card[id^='q'] input[type='radio']")!.dispatchEvent(new Event("change", { bubbles: true }));
      await vi.advanceTimersByTimeAsync(61_000);
      startReply = null;
      send.mockClear();
      document.dispatchEvent(new Event("visibilitychange"));
      await vi.advanceTimersByTimeAsync(0);
      expect(hud.querySelector(".msg")?.textContent).toContain("почни тест заново");
    });
    expect(send).not.toHaveBeenCalled();
    expect(root.querySelector(".msg")?.textContent).toContain("на початку тесту");
  });

  it("asks for the attempt again after a network failure, without waiting for an answer", async () => {
    startReply = { ok: false, reason: "error", message: "offline" };
    submitReply = { ok: true, result: RESULT } as SubmitReply;
    await finishTest(async (hud) => {
      expect(hud.querySelector(".msg")?.textContent).toContain("Не вдалося розпочати");
      startReply = null;
      await vi.advanceTimersByTimeAsync(5000);
      expect(hud.querySelector(".msg")?.textContent).toContain("Спробу розпочато");
    });
    expect(submits()).toBe(1);
  });

  it("names the rules as the reason when they were never accepted", async () => {
    startReply = { ok: false, reason: "terms" };
    const root = await finishTest();
    expect(submits()).toBe(0);
    expect(root.querySelector(".msg")?.textContent).toContain("прийми правила");
  });

  it("offers a retry after the automatic ones and resends the same attempt", async () => {
    submitReply = { ok: false, reason: "error", message: "offline", terminal: false, saved: true };
    const root = await finishTest();
    await vi.advanceTimersByTimeAsync(13_000);
    expect(submits()).toBe(3);
    expect(root.querySelector(".msg")?.textContent).toContain("Результат збережено");

    submitReply = { ok: true, result: RESULT } as SubmitReply;
    root.querySelector<HTMLButtonElement>(".btn")!.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(submits()).toBe(4);
    expect(root.querySelector(".toast")?.textContent).toContain("+80 XP");
  });

  it("asks to sign in and shows the outcome once the background has sent the result", async () => {
    submitReply = { ok: false, reason: "not_connected", message: "", terminal: false, saved: true };
    const root = await finishTest();
    expect(submits()).toBe(1);
    expect(root.querySelector(".btn")?.textContent).toBe("Увійти");

    await fakeBrowser.storage.local.set({ lastResult: { at: 1, attempt_id: ATTEMPT, test_key: "mathematics/846", score: 1, total: 22, result: RESULT } });
    await vi.advanceTimersByTimeAsync(0);
    expect(root.querySelector(".toast")?.textContent).toContain("+80 XP");
  });
});
