/**
 * Wire format between the MAIN-world XHR tap (entrypoints/zno-xhr.content.ts) and the isolated
 * zno content script. Everything received over window.postMessage is untrusted: any page script
 * can forge it, so it is validated here, parsed with the same strict parser as the DOM, and the
 * server re-validates the attempt (server-issued attempt id, server clock, integrity scoring).
 */
export const XHR_MESSAGE_TYPE = "NMT_ARENA_RESULT_XHR";
export const XHR_MESSAGE_SOURCE = "nmt-arena-xhr";
/** zno.osvita.ua endpoints that return the final result: /users/znotest/ and /users/znotest/tag/. */
export const ZNO_RESULT_PATH_RE = /^\/users\/znotest\/(?:tag\/)?$/;
export const MAX_XHR_TEXT = 4 * 1024 * 1024;

export type XhrResultMessage = {
  source: typeof XHR_MESSAGE_SOURCE;
  type: typeof XHR_MESSAGE_TYPE;
  path: string;
  status: number;
  responseText: string;
};

export function isXhrResultMessage(data: unknown): data is XhrResultMessage {
  if (!data || typeof data !== "object") return false;
  const m = data as Record<string, unknown>;
  return (
    m.source === XHR_MESSAGE_SOURCE &&
    m.type === XHR_MESSAGE_TYPE &&
    typeof m.path === "string" &&
    ZNO_RESULT_PATH_RE.test(m.path) &&
    m.status === 200 &&
    typeof m.responseText === "string" &&
    m.responseText.length > 0 &&
    m.responseText.length <= MAX_XHR_TEXT
  );
}

/**
 * Extracts the result markup from the JSON that znoscript8.js `sendEndResult()` receives:
 *   { ok: "ok", result: { list: "<span class='qN number super|good|bad'>…", quest: "<div class='q-info res'>…" } }
 * Returns null for anything else (errors, "save for later" (`result.savetemp`), temp-answer loads).
 */
export function extractResultMarkup(responseText: string): { list: string; quest: string } | null {
  let json: unknown;
  try {
    json = JSON.parse(responseText);
  } catch {
    return null;
  }
  if (!json || typeof json !== "object") return null;
  const data = json as { ok?: unknown; result?: unknown };
  if (data.ok !== "ok" || !data.result || typeof data.result !== "object") return null;
  const result = data.result as { list?: unknown; quest?: unknown; savetemp?: unknown };
  if (result.savetemp !== undefined) return null;
  if (typeof result.list !== "string" || typeof result.quest !== "string") return null;
  return { list: result.list, quest: result.quest };
}
