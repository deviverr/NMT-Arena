import { browser, type Browser } from "wxt/browser";
import { defineBackground } from "wxt/utils/define-background";
import {
  attemptStartResponseSchema,
  attemptStartSchema,
  integritySignalsSchema,
  meResponseSchema,
  parseTestKey,
  sessionResultSchema,
  sessionSubmissionSchema
} from "@nmt-arena/shared";
import { API_URL } from "../lib/config";
import { HttpError, apiFetch, clearSession, getFreshSession, saveSession } from "../lib/auth";
import { closeSpan, focusChanged, initFairPlay, noteTabUrl } from "../lib/fairplay";
import { normalizeDashboard } from "../lib/dashboard";
import type { AttemptStartReply, DashboardReply, Message, StatusPayload, SubmitReply, SubmitResult } from "../lib/messages";
import { detectBrowser } from "../lib/runtime";
import { getStore, removeStore, setStore, type AttemptState } from "../lib/storage";

const ATTEMPT_TTL_MS = 6 * 3600_000;
const ME_TTL_MS = 30_000;
const DASHBOARD_TTL_MS = 20_000;

export default defineBackground(() => {
  browser.runtime.onInstalled.addListener((details) => {
    if (details.reason === "install") {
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
});

// ---------------------------------------------------------------------------

async function handle(message: Message, sender: Browser.runtime.MessageSender): Promise<unknown> {
  switch (message.type) {
    case "auth:session": {
      if (!isFromSite(sender)) return { ok: false, message: "bad_origin" };
      const previous = await getStore("session");
      const saved = await saveSession(message.session);
      if (!saved) return { ok: false, message: "invalid_session" };
      if (previous?.user.id !== saved.user.id) await removeStore("me", "dashboard");
      void refreshMe(true);
      void refreshDashboard(true);
      return { ok: true };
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
  const session = await getFreshSession();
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
  if (!(await getFreshSession())) return;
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
  if (!Object.values(attempts).some((a) => a.status === "active" && a.fair_play)) return;
  if (!(await hasTabsPermission())) return;
  await fn().catch(() => undefined);
}

function updateActiveAttempts(update: (fp: AttemptState["fp"], now: number) => AttemptState["fp"]) {
  return mutateAttempts((attempts) => {
    const now = Date.now();
    for (const attempt of Object.values(attempts)) {
      if (attempt.status === "active" && attempt.fair_play) attempt.fp = update(attempt.fp, now);
    }
  });
}

async function startAttempt(message: Extract<Message, { type: "attempt:start" }>, tabId: number): Promise<AttemptStartReply> {
  if (!(await getFreshSession())) return { ok: false, reason: "not_connected" };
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
  try {
    response = attemptStartResponseSchema.parse(
      await apiFetch(`${API_URL}/api/attempts/start`, { method: "POST", body: JSON.stringify(input.data) })
    );
  } catch (error) {
    if (error instanceof HttpError && error.status === 401) return { ok: false, reason: "not_connected" };
    const terminal = error instanceof HttpError && error.status >= 400 && error.status < 500 && error.status !== 429;
    return { ok: false, reason: "error", message: error instanceof Error ? error.message : "error", terminal };
  }

  let openUrls: (string | undefined)[] = [];
  if (fairPlay) openUrls = (await browser.tabs.query({}).catch(() => [])).map((t) => t.url);
  const startedAt = Date.now();
  await mutateAttempts((attempts) => {
    attempts[String(tabId)] = {
      attempt_id: response.attempt_id,
      tab_id: tabId,
      test_url: input.data.test_url,
      test_key: response.test_key,
      title: input.data.title,
      started_at: startedAt,
      fair_play: fairPlay,
      status: "active",
      fp: initFairPlay(openUrls)
    };
  });
  return { ok: true, attempt_id: response.attempt_id, started_at: startedAt };
}

async function submitAttempt(message: Extract<Message, { type: "attempt:submit" }>, tabId: number): Promise<SubmitReply> {
  const attempt = await mutateAttempts((attempts) => {
    const current = attempts[String(tabId)];
    if (!current || current.attempt_id !== message.attempt_id || current.status !== "active") return null;
    current.status = "submitting";
    current.fp = closeSpan(current.fp, Date.now());
    return { ...current };
  });
  if (!attempt) return { ok: false, reason: "error", message: "Спробу не знайдено або вже надіслано.", terminal: true };

  const fairPlay = attempt.fair_play && (await hasTabsPermission());
  const signals = integritySignalsSchema.safeParse({
    ...message.signals,
    fair_play: fairPlay,
    ai_tabs_open: fairPlay ? attempt.fp.ai_tabs_open : [],
    ai_tab_switches: fairPlay ? attempt.fp.ai_tab_switches : 0,
    ai_tab_ms: fairPlay ? attempt.fp.ai_tab_ms : 0
  });
  const payload = sessionSubmissionSchema.safeParse({
    attempt_id: attempt.attempt_id,
    score: message.score,
    total_questions: message.total_questions,
    client_time_spent_seconds: message.client_time_spent_seconds,
    subject_slug: message.subject_slug,
    signals: signals.success ? signals.data : undefined
  });
  if (!payload.success) {
    await finishAttempt(tabId, attempt, { score: message.score, total: message.total_questions, error: "Некоректні дані результату." });
    return { ok: false, reason: "error", message: "Некоректні дані результату.", terminal: true };
  }

  try {
    const raw = await apiFetch(`${API_URL}/api/sessions`, { method: "POST", body: JSON.stringify(payload.data) });
    const result: SubmitResult = sessionResultSchema.parse(raw);
    await finishAttempt(tabId, attempt, { score: message.score, total: message.total_questions, result });
    void refreshMe(true);
    void refreshDashboard(true);
    return { ok: true, result };
  } catch (error) {
    const status = error instanceof HttpError ? error.status : 0;
    const terminal = status >= 400 && status < 500 && status !== 401 && status !== 429;
    const text = status === 401 ? "Потрібно знову увійти в NMT Arena." : error instanceof Error ? error.message : "Помилка мережі";
    if (terminal || status === 401) {
      await finishAttempt(tabId, attempt, { score: message.score, total: message.total_questions, error: text });
    } else {
      // transient: allow the content script to retry (bounded on its side)
      await mutateAttempts((attempts) => {
        const current = attempts[String(tabId)];
        if (current?.attempt_id === attempt.attempt_id) current.status = "active";
      });
    }
    return { ok: false, reason: status === 401 ? "not_connected" : "error", message: text, terminal: terminal || status === 401 };
  }
}

async function finishAttempt(
  tabId: number,
  attempt: AttemptState,
  outcome: { score: number; total: number; result?: SubmitResult; error?: string }
) {
  await mutateAttempts((attempts) => {
    if (attempts[String(tabId)]?.attempt_id === attempt.attempt_id) delete attempts[String(tabId)];
  });
  await setStore("lastResult", {
    at: Date.now(),
    test_key: attempt.test_key,
    title: attempt.title,
    ...outcome
  });
}
