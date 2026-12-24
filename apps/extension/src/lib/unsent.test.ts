import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { isFinalSubmitStatus } from "@nmt-arena/zno-tracker";
import background from "../entrypoints/background";
import { HttpError, getFreshSession } from "./auth";
import type { Message, SubmitReply } from "./messages";
import { getStore, setStore, type UnsentResult } from "./storage";
import { countUnsent, flushUnsent, saveUnsent, sendUnsent } from "./unsent";

const USER = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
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
const SIGNALS = { hidden_count: 0, hidden_ms: 0, blur_count: 0, blur_ms: 0, paste_count: 0, copy_count: 0, answer_events: [], ai_extension_markers: [] };

const session = (user = USER, expiresIn = 3600) => ({
  access_token: "access",
  refresh_token: "refresh",
  expires_at: Math.floor(Date.now() / 1000) + expiresIn,
  user: { id: user, username: "ann" }
});
const item = (over: Partial<UnsentResult> = {}): UnsentResult => ({
  user_id: USER,
  test_key: "mathematics/846",
  started_at: Date.now() - 60_000,
  last_try_at: 0,
  conflicts: 0,
  payload: { attempt_id: ATTEMPT, score: 10, total_questions: 22, signals: { ...SIGNALS, fair_play: false, ai_tabs_open: [], ai_tab_switches: 0, ai_tab_ms: 0 } },
  ...over
});
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
const submits = () => fetchMock.mock.calls.filter(([url]) => url.endsWith("/api/sessions"));

beforeEach(async () => {
  fakeBrowser.reset();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  await setStore("session", session());
});

describe("isFinalSubmitStatus", () => {
  it("retries what may pass later and gives up on real answers", () => {
    for (const status of [0, 401, 429, 500, 503]) expect(isFinalSubmitStatus(status, 0), String(status)).toBe(false);
    for (const status of [400, 403, 404, 410, 426]) expect(isFinalSubmitStatus(status, 0), String(status)).toBe(true);
    expect([0, 1, 2].map((conflicts) => isFinalSubmitStatus(409, conflicts))).toEqual([false, false, true]);
  });
});

describe("token refresh", () => {
  beforeEach(() => setStore("session", session(USER, -10)));

  it("keeps the session and reports a retryable status when the refresh fails temporarily", async () => {
    for (const failure of [() => Promise.reject(new TypeError("offline")), () => Promise.resolve(json(429, {})), () => Promise.resolve(json(502, {}))]) {
      fetchMock.mockImplementation(failure);
      const error = await getFreshSession().catch((e: unknown) => e);
      expect(error).toBeInstanceOf(HttpError);
      expect(isFinalSubmitStatus((error as HttpError).status, 0)).toBe(false);
      expect((error as HttpError).status).not.toBe(401);
      expect(await getStore("session")).toBeTruthy();
    }
  });

  it("disconnects when the refresh token is rejected", async () => {
    fetchMock.mockResolvedValue(json(400, {}));
    expect(await getFreshSession()).toBeNull();
    expect(await getStore("session")).toBeUndefined();
  });
});

describe("unsent results", () => {
  it("keeps the result while the server is unreachable, then sends it", async () => {
    await saveUnsent(item());
    fetchMock.mockRejectedValueOnce(new TypeError("offline"));
    expect(await sendUnsent(ATTEMPT)).toMatchObject({ ok: false, terminal: false, saved: true });
    expect(await countUnsent(USER)).toBe(1);

    fetchMock.mockResolvedValueOnce(json(200, { ...RESULT, already: true }));
    expect(await flushUnsent(true)).toBe(1);
    expect(await getStore("unsent")).toEqual({});
    expect(await getStore("lastResult")).toMatchObject({ attempt_id: ATTEMPT, score: 10, result: { xp_earned: 80 } });
    // A late retry from the test page gets the stored outcome, not an error.
    expect(await sendUnsent(ATTEMPT)).toMatchObject({ ok: true });
  });

  it("drops the result on a final answer and passes on the server's message", async () => {
    await saveUnsent(item());
    fetchMock.mockResolvedValue(json(426, { error: "Онови розширення." }));
    expect(await sendUnsent(ATTEMPT)).toEqual({ ok: false, reason: "error", message: "Онови розширення.", terminal: true });
    expect(await getStore("unsent")).toEqual({});
  });

  it("gives up on 409 only after two retries", async () => {
    await saveUnsent(item());
    fetchMock.mockImplementation(async () => json(409, { error: "Обробляється" }));
    const replies = [await sendUnsent(ATTEMPT), await sendUnsent(ATTEMPT), await sendUnsent(ATTEMPT)];
    expect(replies.map((r) => !r.ok && r.terminal)).toEqual([false, false, true]);
  });

  it("keeps the result through a rejected session until the owner signs in again", async () => {
    await saveUnsent(item());
    fetchMock.mockImplementation(async (url) => json(url.includes("/auth/v1/token") ? 400 : 401, {}));
    expect(await sendUnsent(ATTEMPT)).toMatchObject({ reason: "not_connected", terminal: false });

    await setStore("session", session(OTHER));
    fetchMock.mockClear();
    expect(await flushUnsent(true)).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await countUnsent(OTHER)).toBe(0);

    await setStore("session", session());
    fetchMock.mockImplementation(async () => json(200, RESULT));
    expect(await flushUnsent(true)).toBe(1);
  });

  it("drops results older than 6 hours without sending them", async () => {
    await saveUnsent(item({ started_at: Date.now() - 6 * 3600_000 - 1 }));
    expect(await flushUnsent(false)).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await getStore("unsent")).toEqual({});
  });

  it("shares one request between parallel sends and spaces out automatic resends", async () => {
    await saveUnsent(item());
    fetchMock.mockImplementation(async () => json(500, {}));
    await Promise.all([sendUnsent(ATTEMPT), sendUnsent(ATTEMPT)]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await flushUnsent(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await flushUnsent(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("attempt:submit in the background", () => {
  const submit: Message = { type: "attempt:submit", attempt_id: ATTEMPT, score: 10, total_questions: 22, signals: SIGNALS };
  const sender = { id: fakeBrowser.runtime.id, url: "https://zno.osvita.ua/mathematics/846/", tab: { id: 7 } };

  function post(message: Message) {
    return new Promise<SubmitReply>((resolve) => {
      void fakeBrowser.runtime.onMessage.trigger(message, sender as never, resolve as never);
    });
  }

  it("stores the result before sending and resends it after the worker died mid-submit", async () => {
    await setStore("attempts", {
      "7": {
        attempt_id: ATTEMPT,
        user_id: USER,
        tab_id: 7,
        test_url: sender.url,
        test_key: "mathematics/846",
        started_at: Date.now() - 60_000,
        fair_play: false,
        fp: { ai_tabs_open: [], ai_tab_switches: 0, ai_tab_ms: 0, ai_active_since: null }
      }
    });
    background.main();
    fetchMock.mockReturnValueOnce(new Promise(() => undefined)); // the worker dies waiting for this answer
    void post(submit);
    await vi.waitFor(() => expect(submits()).toHaveLength(1));
    expect(await getStore("attempts")).toEqual({});
    expect(await getStore("unsent")).toHaveProperty(ATTEMPT);

    fakeBrowser.runtime.onMessage.removeAllListeners();
    vi.resetModules();
    (await import("../entrypoints/background")).default.main();

    fetchMock.mockImplementation(async (url) => (url.endsWith("/api/sessions") ? json(200, RESULT) : json(500, {})));
    expect(await post(submit)).toMatchObject({ ok: true });
    expect(submits()).toHaveLength(2);
  });
});
