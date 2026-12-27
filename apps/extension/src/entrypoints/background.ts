import { browser, type Browser } from "wxt/browser";
import { defineBackground } from "wxt/utils/define-background";
import {
  attemptStartResponseSchema,
  attemptStartSchema,
  integritySignalsSchema,
  meResponseSchema,
  parseTestKey,
  sessionSubmissionSchema
} from "@nmt-arena/shared";
import { API_URL } from "../lib/config";
import { HttpError, apiFetch, clearSession, getFreshSession, saveSession } from "../lib/auth";
import { closeSpan, focusChanged, initFairPlay, noteTabUrl } from "../lib/fairplay";
import { normalizeDashboard } from "../lib/dashboard";
import type { AttemptStartReply, DashboardReply, Message, StatusPayload, SubmitReply } from "../lib/messages";
import { detectBrowser } from "../lib/runtime";
import { fetchSiteSession } from "../lib/site-session";
import { getStore, removeStore, setStore, type AttemptState } from "../lib/storage";
import { countUnsent, flushUnsent, hasUnsent, saveUnsent, sendUnsent } from "../lib/unsent";

const ATTEMPT_TTL_MS = 6 * 3600_000;
const ME_TTL_MS = 30_000;
const DASHBOARD_TTL_MS = 20_000;

export default defineBackground(() => {
  browser.runtime.onInstalled.addListener((details) => {
    if (details.reason === "install") {
      void connectFromSite();
      void browser.tabs.create({ url: browser.runtime.getURL("/onboarding.html") });
    }
  });

  browser.runtime.onMessage.addListener((raw: unknown, sender: Browser.runtime.MessageSender, sendResponse: (r: unknown) => void) => {
    const message = raw as Message;
    if (!message || typeof message !== "object" || typeof message.type !== "string") return false;
    if (sender.id !== browser.runtime.id) return false;
    handle(message, sender)
      .then(sendResponse)
      .catch((error: unknown) => sendResponse({ ok: false, reason: "error", message: String(error), terminal: false }));
    return true;
  });

  // ---- fair-play mode: tab focus tracking (requires optional "tabs" permission) ----
  browser.tabs.onActivated.addListener(({ tabId }) => {
    void withFairPlay(async () => {
      const tab = await browser.tabs.get(tabId).catch(() => null);
      await updateActiveAttempts((fp, now) => focusChanged(fp, tab?.url ?? null, now));
    });
  });
  browser.tabs.onUpdated.addListener((_tabId, changeInfo, tab) => {
    if (!changeInfo.url) return;
    void withFairPlay(async () => {
      const focused = tab.active && (await isWindowFocused(tab.windowId));
      await updateActiveAttempts((fp, now) => (focused ? focusChanged(fp, changeInfo.url, now) : noteTabUrl(fp, changeInfo.url)));
    });
  });
  browser.windows?.onFocusChanged.addListener((windowId) => {
    void withFairPlay(async () => {
      if (windowId === browser.windows.WINDOW_ID_NONE) {
        await updateActiveAttempts((fp, now) => closeSpan(fp, now));
        return;
      }
      const [tab] = await browser.tabs.query({ active: true, windowId });
      await updateActiveAttempts((fp, now) => focusChanged(fp, tab?.url ?? null, now));
    });
  });
  browser.tabs.onRemoved.addListener((tabId) => {
    void mutateAttempts((attempts) => {
      delete attempts[String(tabId)];
    });
  });

  // Results that couldn't be sent before the worker (or the browser) stopped.
  void resendUnsent(false);
});

// ---------------------------------------------------------------------------

/**
 * A student who is already signed in on the site is connected right after installing: content
 * scripts don't run in tabs that were open before. When the browser withholds the site's cookies
 * nothing happens, and the next visit to the site connects as usual.
 */
async function connectFromSite() {
  try {
    const session = await fetchSiteSession(`${API_URL}/api/extension/session`, "include");
    // A site page may have connected the extension while this request was in flight.
    if (session && !(await getStore("session"))) await acceptSession(session);
  } catch {
    /* offline or an unexpected answer: the next visit to the site connects */
  }
}

async function acceptSession(session: unknown) {
  const previous = await getStore("session");
  const saved = await saveSession(session);
  if (!saved) return false;
  if (previous?.user.id !== saved.user.id) await removeStore("me", "dashboard");
  void refreshMe(true);
  void refreshDashboard(true);
  void resendUnsent(true);
  return true;
}

async function handle(message: Message, sender: Browser.runtime.MessageSender): Promise<unknown> {
  switch (message.type) {
    case "auth:session": {
      if (!isFromSite(sender)) return { ok: false, message: "bad_origin" };
      return (await acceptSession(message.session)) ? { ok: true } : { ok: false, message: "invalid_session" };
    }
    case "auth:logout":
      if (!isFromExtensionPage(sender)) return { ok: false };
      await clearSession();
      return { ok: true };
    case "status:get":
      return status(Boolean(message.refreshMe));
    case "login:open": {
      const provider = message.provider === "google" || message.provider === "discord" ? `&provider=${message.provider}` : "";
      await browser.tabs.create({ url: `${API_URL}/login?source=extension&next=${encodeURIComponent("/profile/me")}${provider}` });
      return { ok: true };
    }
    case "welcome:open":
      await browser.tabs.create({ url: `${API_URL}/welcome` });
      return { ok: true };
    case "dashboard:get":
      if (!isFromExtensionPage(sender)) return { ok: false, reason: "error", message: "bad_sender" };
      return refreshDashboard(Boolean(message.refresh));
    case "fairplay:changed":
      return { ok: true, fairPlay: await hasTabsPermission() };
    case "attempt:start":
      if (!isFromZno(sender) || sender.tab?.id === undefined) return { ok: false, reason: "error", message: "bad_sender", terminal: true };
      return startAttempt(message, sender.tab.id);
    case "attempt:submit":
      if (!isFromZno(sender) || sender.tab?.id === undefined) return { ok: false, reason: "error", message: "bad_sender", terminal: true };
      return submitAttempt(message, sender.tab.id);
    case "unsent:retry":
      if (!isFromExtensionPage(sender)) return { ok: false };
      await resendUnsent(true);
      return { ok: true };
    default:
      return { ok: false };
  }
}

function originOf(url: string | undefined) {
  try {
    return url ? new URL(url).origin : null;
  } catch {
    return null;
  }
}
const isFromSite = (s: Browser.runtime.MessageSender) => originOf(s.url) === new URL(API_URL).origin && Boolean(s.tab);
const isFromZno = (s: Browser.runtime.MessageSender) => originOf(s.url) === "https://zno.osvita.ua";
const isFromExtensionPage = (s: Browser.runtime.MessageSender) => Boolean(s.url?.startsWith(browser.runtime.getURL("/")));

async function hasTabsPermission() {
  try {
    return await browser.permissions.contains({ permissions: ["tabs"] });
  } catch {
    return false;
  }
}

async function isWindowFocused(windowId: number) {
  try {
    return (await browser.windows.get(windowId)).focused;
  } catch {
    return true;
  }
}

async function status(refresh: boolean): Promise<StatusPayload> {
  if (refresh) await refreshMe(false).catch(() => undefined);
  const [session, me, lastResult, fairPlay, dashboard] = await Promise.all([
    getStore("session"),
    getStore("me"),
    getStore("lastResult"),
    hasTabsPermission(),
    getStore("dashboard")
  ]);
  const ownDashboard = session && dashboard?.user_id === session.user.id ? dashboard : null;
  return {
    connected: Boolean(session),
    user: session?.user ?? null,
    me: session && me && me.id === session.user.id ? me : null,
    fairPlay,
    lastResult: lastResult ?? null,
    unsent: await countUnsent(session?.user.id),
    coins:
      typeof ownDashboard?.profile?.coin_balance === "number"
        ? ownDashboard.profile.coin_balance
        : session && me?.id === session.user.id && typeof me.coin_balance === "number"
          ? me.coin_balance
          : null
  };
}

/** GET /api/extension/summary with a Bearer token; cached so popup polling stays under the site's rate limit. */
async function refreshDashboard(force: boolean): Promise<DashboardReply> {
  const session = await getStore("session");
  if (!session) return { ok: false, reason: "not_connected" };
  const cached = await getStore("dashboard");
  const own = cached?.user_id === session.user.id ? cached : undefined;
  if (!force && own && Date.now() - own.fetched_at < DASHBOARD_TTL_MS) return { ok: true, dashboard: own, fetched_at: own.fetched_at };
  try {
    const dashboard = normalizeDashboard(await apiFetch(`${API_URL}/api/extension/summary`));
    if (!dashboard) return { ok: false, reason: "error", message: "Некоректна відповідь сервера", dashboard: own };
    const fetchedAt = Date.now();
    // The session may have changed while the request was in flight.
    if ((await getStore("session"))?.user.id !== session.user.id) return { ok: false, reason: "not_connected" };
    await setStore("dashboard", { ...dashboard, fetched_at: fetchedAt, user_id: session.user.id });
    return { ok: true, dashboard, fetched_at: fetchedAt };
  } catch (error) {
    if (error instanceof HttpError && error.status === 401) return { ok: false, reason: "not_connected" };
    const message = error instanceof Error ? error.message : "Не вдалося оновити дані";
    return own ? { ok: true, dashboard: own, fetched_at: own.fetched_at, stale: true } : { ok: false, reason: "error", message };
  }
}

async function refreshMe(force: boolean) {
  const cached = await getStore("me");
  if (!force && cached && Date.now() - cached.fetched_at < ME_TTL_MS) return;
  if (!(await getStore("session"))) return;
  try {
    const parsed = meResponseSchema.safeParse(await apiFetch(`${API_URL}/api/me`));
    if (parsed.success) await setStore("me", { ...parsed.data, fetched_at: Date.now() });
  } catch {
    /* keep cached profile; a rejected refresh token clears the session inside auth.ts */
  }
}

// ---- attempts ----------------------------------------------------------------

let attemptsLock: Promise<unknown> = Promise.resolve();
function mutateAttempts<T>(fn: (attempts: Record<string, AttemptState>) => T | Promise<T>): Promise<T> {
  const run = attemptsLock.then(async () => {
    const attempts = { ...((await getStore("attempts")) ?? {}) };
    const now = Date.now();
    for (const [key, attempt] of Object.entries(attempts)) {
      if (now - attempt.started_at > ATTEMPT_TTL_MS) delete attempts[key];
    }
    const result = await fn(attempts);
    await setStore("attempts", attempts);
    return result;
  });
  attemptsLock = run.catch(() => undefined);
  return run;
}

async function withFairPlay(fn: () => Promise<void>) {
  const attempts = (await getStore("attempts")) ?? {};
  if (!Object.values(attempts).some((a) => a.fair_play)) return;
  if (!(await hasTabsPermission())) return;
  await fn().catch(() => undefined);
}

function updateActiveAttempts(update: (fp: AttemptState["fp"], now: number) => AttemptState["fp"]) {
  return mutateAttempts((attempts) => {
    const now = Date.now();
    for (const attempt of Object.values(attempts)) {
      if (attempt.fair_play) attempt.fp = update(attempt.fp, now);
    }
  });
}

async function startAttempt(message: Extract<Message, { type: "attempt:start" }>, tabId: number): Promise<AttemptStartReply> {
  const testKey = parseTestKey(message.test_url);
  if (!testKey) return { ok: false, reason: "error", message: "not_a_test", terminal: true };

  const fairPlay = await hasTabsPermission();
  const input = attemptStartSchema.safeParse({
    test_url: message.test_url.split("#")[0],
    question_count: message.question_count && message.question_count >= 3 && message.question_count <= 200 ? message.question_count : undefined,
    title: message.title?.slice(0, 200) || undefined,
    client_version: browser.runtime.getManifest().version,
    browser: detectBrowser(),
    fair_play: fairPlay
  });
  if (!input.success) return { ok: false, reason: "error", message: "invalid_input", terminal: true };

  let response;
  let userId: string;
  try {
    const session = await getFreshSession();
    if (!session) return { ok: false, reason: "not_connected" };
    userId = session.user.id;
    // First, or the server could hand out the unsent test's attempt again.
    await resendUnsent(true);
    response = attemptStartResponseSchema.parse(
      await apiFetch(`${API_URL}/api/attempts/start`, { method: "POST", body: JSON.stringify(input.data) })
    );
  } catch (error) {
    if (error instanceof HttpError && error.status === 401) return { ok: false, reason: "not_connected" };
    // The server names the /welcome page when the student has not accepted the rules yet.
    if (error instanceof HttpError && error.status === 403 && error.message.includes("/welcome")) return { ok: false, reason: "terms" };
    const terminal = error instanceof HttpError && error.status >= 400 && error.status < 500 && error.status !== 429;
    return { ok: false, reason: "error", message: error instanceof Error ? error.message : "error", terminal };
  }

  let openUrls: (string | undefined)[] = [];
  if (fairPlay) openUrls = (await browser.tabs.query({}).catch(() => [])).map((t) => t.url);
  const startedAt = Date.now();
  await mutateAttempts((attempts) => {
    attempts[String(tabId)] = {
      attempt_id: response.attempt_id,
      user_id: userId,
      tab_id: tabId,
      test_url: input.data.test_url,
      test_key: response.test_key,
      title: input.data.title,
      started_at: startedAt,
      fair_play: fairPlay,
      fp: initFairPlay(openUrls)
    };
  });
  return { ok: true, attempt_id: response.attempt_id, started_at: startedAt };
}

async function submitAttempt(message: Extract<Message, { type: "attempt:submit" }>, tabId: number): Promise<SubmitReply> {
  // A repeated submit (e.g. the worker died while sending) goes on with the stored result.
  if (!(await hasUnsent(message.attempt_id))) {
    const invalid = await storeResult(message, tabId);
    if (invalid) return invalid;
  }
  const reply = await sendUnsent(message.attempt_id);
  if (reply.ok) refreshProfile();
  return reply;
}

/** Turns the tab's active attempt into a stored unsent result. Returns a reply only when that is impossible. */
async function storeResult(message: Extract<Message, { type: "attempt:submit" }>, tabId: number): Promise<SubmitReply | null> {
  const tabsAllowed = await hasTabsPermission();
  return mutateAttempts(async (attempts) => {
    const attempt = attempts[String(tabId)];
    if (!attempt || attempt.attempt_id !== message.attempt_id) return null; // already settled: sendUnsent knows the outcome
    const fairPlay = attempt.fair_play && tabsAllowed;
    const fp = closeSpan(attempt.fp, Date.now());
    const signals = integritySignalsSchema.safeParse({
      ...message.signals,
      fair_play: fairPlay,
      ai_tabs_open: fairPlay ? fp.ai_tabs_open : [],
      ai_tab_switches: fairPlay ? fp.ai_tab_switches : 0,
      ai_tab_ms: fairPlay ? fp.ai_tab_ms : 0
    });
    const payload = sessionSubmissionSchema.safeParse({
      attempt_id: attempt.attempt_id,
      score: message.score,
      total_questions: message.total_questions,
      client_time_spent_seconds: message.client_time_spent_seconds,
      subject_slug: message.subject_slug,
      signals: signals.success ? signals.data : undefined
    });
    const { attempt_id, test_key, title } = attempt;
    if (!payload.success) {
      const error = "Некоректні дані результату.";
      delete attempts[String(tabId)];
      await setStore("lastResult", { at: Date.now(), attempt_id, test_key, title, score: message.score, total: message.total_questions, error });
      return { ok: false, reason: "error", message: error, terminal: true };
    }
    await saveUnsent({ user_id: attempt.user_id, test_key, title, started_at: attempt.started_at, last_try_at: 0, conflicts: 0, payload: payload.data });
    delete attempts[String(tabId)];
    return null;
  });
}

async function resendUnsent(force: boolean) {
  const sent = await flushUnsent(force).catch(() => 0);
  if (sent > 0) refreshProfile();
}

function refreshProfile() {
  void refreshMe(true);
  void refreshDashboard(true);
}
