// Injected after each zno.osvita.ua page loads. Mirrors the extension's content controller, but
// all network calls happen in the app: this script only reports page info, distraction signals
// and the parsed result. Counts and durations only — no page text, keystrokes or clipboard.
import {
  SignalTracker,
  isXhrResultMessage,
  looksLikeTestPage,
  parseTestPage,
  parseZnoResult,
  parseZnoXhrResult,
  type ZnoResult
} from "@nmt-arena/zno-tracker";
import { TRACKER_GLOBAL, type PageMessage } from "../protocol";

type Bridge = { postMessage(message: string): void };
const w = window as unknown as Window & { ReactNativeWebView?: Bridge } & Record<string, unknown>;

function post(message: PageMessage) {
  try {
    w.ReactNativeWebView?.postMessage(JSON.stringify(message));
  } catch {
    /* app bridge unavailable */
  }
}

function run() {
  if (w[TRACKER_GLOBAL]) return;
  w[TRACKER_GLOBAL] = true;
  const url = location.href;
  const test = parseTestPage(document, url);
  const wrap = document.querySelector("#wrap");
  post({ v: 1, type: "page", url, test, looksLikeTest: looksLikeTestPage(document) });
  if (!test || !wrap) return;

  let latched = false;
  const tracker = new SignalTracker(document, window, (kind, question) => {
    if (!latched) post({ v: 1, type: "signal", kind, ...(question ? { question } : {}) });
  });
  tracker.start();

  const finish = (result: ZnoResult | null) => {
    if (!result || latched) return;
    latched = true;
    observer.disconnect();
    window.removeEventListener("message", onMessage);
    tracker.stop();
    post({ v: 1, type: "result", url, result, signals: tracker.snapshot() });
  };

  const onMessage = (event: MessageEvent) => {
    if (latched || event.source !== window || event.origin !== location.origin) return;
    if (isXhrResultMessage(event.data)) finish(parseZnoXhrResult(event.data.responseText, url));
  };
  window.addEventListener("message", onMessage);

  let debounce: ReturnType<typeof setTimeout> | null = null;
  const observer = new MutationObserver(() => {
    if (latched) return;
    if (debounce) clearTimeout(debounce);
    debounce = setTimeout(() => finish(parseZnoResult(document, url)), 500);
  });
  observer.observe(wrap, { childList: true });
}

try {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run, { once: true });
  else run();
} catch {
  /* never break the site */
}
