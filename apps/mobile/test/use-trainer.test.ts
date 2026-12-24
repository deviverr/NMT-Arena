// @vitest-environment jsdom
import { act, createElement } from "react";
// @ts-expect-error react-dom has no types here (only expo web and this test use it)
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PageMessage } from "../src/trainer/protocol";

const api = vi.fn();
class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}
vi.mock("react-native", () => ({ AppState: { addEventListener: () => ({ remove() {} }) }, Platform: { OS: "android" } }));
vi.mock("expo-application", () => ({ nativeApplicationVersion: "1.0.0" }));
vi.mock("@/lib/secure-storage", () => ({ secureStorage: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined } }));
vi.mock("@/lib/api", () => ({ api, ApiError }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const { useTrainer } = await import("../src/trainer/use-trainer");

const url = "https://zno.osvita.ua/mathematics/846/";
const page: PageMessage = { v: 1, type: "page", url, test: { test_key: "mathematics/846", question_count: 22, title: "Тест" }, looksLikeTest: true };
const result: PageMessage = {
  v: 1,
  type: "result",
  url,
  result: { score: 10, total_questions: 22, subject_slug: "math" } as never,
  signals: { hidden_count: 0, hidden_ms: 0, blur_count: 0, blur_ms: 0, paste_count: 0, copy_count: 0, answer_events: [], ai_extension_markers: [] }
};
const RESULT = {
  xp_earned: 80,
  new_total_xp: 1280,
  rank: "Учень",
  streak: 4,
  badges_earned: [],
  daily_challenge: { won: false, xp: 0, first: false },
  integrity: { status: "clean", score: 100, message: "Чесна гра", sanction_until: null }
};

let trainer: ReturnType<typeof useTrainer>;
let unmount: () => void;

beforeEach(async () => {
  vi.useFakeTimers();
  api.mockReset();
  api.mockImplementation(async (path: string) => {
    if (path === "/api/attempts/start") return { attempt_id: "33333333-3333-4333-8333-333333333333", test_key: "mathematics/846", started_at: "2026-01-01T00:00:00Z" };
    throw new ApiError("offline", 0);
  });
  const root = createRoot(document.createElement("div"));
  const Probe = () => {
    trainer = useTrainer("ann");
    return null;
  };
  await act(async () => root.render(createElement(Probe)));
  unmount = () => act(() => root.unmount());
});
afterEach(() => {
  unmount();
  vi.useRealTimers();
});

describe("useTrainer", () => {
  it("goes back to the running attempt when the same test page reloads", async () => {
    await act(async () => trainer.onPageMessage(page));
    expect(trainer.state.phase).toBe("active");
    const { startedAt } = trainer.state;
    await act(async () => trainer.onPageMessage({ v: 1, type: "signal", kind: "answer", question: 3 }));
    await act(async () => trainer.onPageMessage(page));
    expect(trainer.state).toMatchObject({ phase: "active", startedAt, answered: 1 });
    expect(api).toHaveBeenCalledTimes(1);
  });

  it("offers a retry when the result can't be sent, and shows the result once it is", async () => {
    await act(async () => trainer.onPageMessage(page));
    await act(async () => trainer.onPageMessage(result));
    await act(async () => vi.advanceTimersByTimeAsync(13_000));
    expect(trainer.state.phase).toBe("unsent");

    api.mockResolvedValue(RESULT);
    await act(async () => trainer.retry());
    expect(trainer.state).toMatchObject({ phase: "done", result: { xp_earned: 80, score: 10, total: 22 } });
  });

  it("ignores distractions before the first answer", async () => {
    await act(async () => trainer.onPageMessage(page));
    await act(async () => trainer.onPageMessage({ v: 1, type: "signal", kind: "hidden" }));
    expect(trainer.state.distractions).toBe(0);
    await act(async () => trainer.onPageMessage({ v: 1, type: "signal", kind: "answer", question: 1 }));
    await act(async () => trainer.onPageMessage({ v: 1, type: "signal", kind: "hidden" }));
    expect(trainer.state.distractions).toBe(1);
  });
});
