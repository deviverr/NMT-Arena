import { beforeEach, describe, expect, it, vi } from "vitest";

const store = new Map<string, string>();
const api = vi.fn();
class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}
vi.mock("@/lib/secure-storage", () => ({
  secureStorage: {
    getItem: async (k: string) => store.get(k) ?? null,
    setItem: async (k: string, v: string) => void store.set(k, v),
    removeItem: async (k: string) => void store.delete(k)
  }
}));
vi.mock("@/lib/api", () => ({ api, ApiError }));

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
const item = (startedAt = Date.now()) => ({
  user_id: "ann",
  started_at: startedAt,
  conflicts: 0,
  payload: { attempt_id: ATTEMPT, score: 10, total_questions: 22, signals: {} as never }
});

/** A fresh module = the app was restarted; only the storage survives. */
async function launch() {
  vi.resetModules();
  const unsent = await import("../src/trainer/unsent");
  const settled = vi.fn();
  unsent.onUnsentSettled(settled);
  return { ...unsent, settled };
}

beforeEach(() => {
  store.clear();
  api.mockReset();
});

describe("unsent results", () => {
  it("survive an app restart and are sent on the next start", async () => {
    const first = await launch();
    api.mockRejectedValue(new ApiError("offline", 0));
    await first.saveUnsent(item());
    expect(await first.sendUnsent(ATTEMPT)).toEqual({ status: "retry" });

    const second = await launch();
    api.mockResolvedValue({ ...RESULT, already: true });
    await second.flushUnsent("someone-else");
    expect(second.settled).not.toHaveBeenCalled();
    await second.flushUnsent("ann");
    expect(second.settled).toHaveBeenCalledTimes(1);
    expect(second.settled.mock.calls[0]?.[1]).toMatchObject({ status: "sent", result: { xp_earned: 80 } });
    expect(store.size).toBe(0);
    expect(await second.sendUnsent(ATTEMPT)).toEqual({ status: "gone" });
  });

  it("keep retryable failures and drop final ones", async () => {
    const app = await launch();
    await app.saveUnsent(item());
    for (const status of [401, 429, 503, 409, 409]) {
      api.mockRejectedValueOnce(new ApiError("later", status));
      expect(await app.sendUnsent(ATTEMPT), String(status)).toEqual({ status: "retry" });
    }
    api.mockRejectedValueOnce(new ApiError("Цю спробу вже зараховано.", 409));
    expect(await app.sendUnsent(ATTEMPT)).toEqual({ status: "final", message: "Цю спробу вже зараховано." });
    expect(store.size).toBe(0);
  });

  it("expire after 6 hours without a request", async () => {
    const app = await launch();
    await app.saveUnsent(item(Date.now() - 6 * 3600_000 - 1));
    await app.flushUnsent("ann");
    expect(api).not.toHaveBeenCalled();
    expect(app.settled.mock.calls[0]?.[1]).toMatchObject({ status: "final" });
    expect(store.size).toBe(0);
  });

  it("share one request between parallel sends", async () => {
    const app = await launch();
    await app.saveUnsent(item());
    api.mockResolvedValue(RESULT);
    await Promise.all([app.sendUnsent(ATTEMPT), app.flushUnsent("ann")]);
    expect(api).toHaveBeenCalledTimes(1);
    expect(app.settled).toHaveBeenCalledTimes(1);
  });
});
