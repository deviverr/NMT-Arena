import type { ContentSignals, TestPageInfo, ZnoResult } from "@nmt-arena/zno-tracker";

/**
 * Messages the injected tracker (running inside zno.osvita.ua in the trainer WebView) posts to
 * the app. Untrusted: any page script can call ReactNativeWebView.postMessage, so the app
 * validates shape and origin, and the server re-verifies every attempt.
 */
export type PageMessage =
  | { v: 1; type: "page"; url: string; test: TestPageInfo | null; looksLikeTest: boolean }
  | { v: 1; type: "signal"; kind: "hidden" | "blur" | "paste" | "copy" | "ai-extension" | "answer" | "return"; question?: number }
  | { v: 1; type: "result"; url: string; result: ZnoResult; signals: ContentSignals };

export const TRACKER_GLOBAL = "__nmtArenaTracker";

export function parsePageMessage(raw: string): PageMessage | null {
  if (raw.length > 200_000) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== "object") return null;
  const m = data as Record<string, unknown>;
  if (m.v !== 1 || typeof m.type !== "string") return null;
  switch (m.type) {
    case "page":
      return typeof m.url === "string" && typeof m.looksLikeTest === "boolean" && (m.test === null || isTestInfo(m.test)) ? (m as PageMessage) : null;
    case "signal":
      return typeof m.kind === "string" && ["hidden", "blur", "paste", "copy", "ai-extension", "answer", "return"].includes(m.kind) ? (m as PageMessage) : null;
    case "result":
      return typeof m.url === "string" && isResult(m.result) && !!m.signals && typeof m.signals === "object" ? (m as PageMessage) : null;
    default:
      return null;
  }
}

function isTestInfo(value: unknown): value is TestPageInfo {
  return !!value && typeof value === "object" && typeof (value as TestPageInfo).test_key === "string";
}

function isResult(value: unknown): value is ZnoResult {
  if (!value || typeof value !== "object") return false;
  const r = value as ZnoResult;
  return Number.isInteger(r.score) && Number.isInteger(r.total_questions) && r.score >= 0 && r.score <= r.total_questions && r.total_questions >= 3 && r.total_questions <= 200;
}

/** Only these hosts may be shown inside the trainer; anything else opens in the system browser. */
export const TRAINER_HOSTS = ["zno.osvita.ua"];

export function isTrainerUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && TRAINER_HOSTS.includes(u.hostname);
  } catch {
    return false;
  }
}
