import { MAX_XHR_TEXT, XHR_MESSAGE_SOURCE, XHR_MESSAGE_TYPE, ZNO_RESULT_PATH_RE, type XhrResultMessage } from "./xhr";

/**
 * Page-world tap on zno.osvita.ua's own jQuery XHR. It only forwards the response of the
 * "finish test" POST (`do=send_all_serdata` to /users/znotest/ or /users/znotest/tag/) to the
 * tracker via window.postMessage. Used by the extension's MAIN-world content script and by the
 * mobile app trainer's WebView (injected before content loads). Nothing leaves the page here.
 */
export function installXhrTap(win: Window & typeof globalThis = window) {
  const proto = win.XMLHttpRequest.prototype;
  const marker = "__nmtArenaXhrTap";
  if ((proto as unknown as Record<string, unknown>)[marker]) return;
  (proto as unknown as Record<string, unknown>)[marker] = true;
  const tracked = new WeakMap<XMLHttpRequest, string>();
  const originalOpen = proto.open;
  const originalSend = proto.send;

  proto.open = function open(this: XMLHttpRequest, method: string, url: string | URL, ...rest: unknown[]) {
    try {
      const u = new URL(String(url), win.location.href);
      if (method.toUpperCase() === "POST" && u.origin === win.location.origin && ZNO_RESULT_PATH_RE.test(u.pathname)) tracked.set(this, u.pathname);
      else tracked.delete(this);
    } catch {
      tracked.delete(this);
    }
    return (originalOpen as (...a: unknown[]) => void).apply(this, [method, url, ...rest]);
  } as typeof proto.open;

  proto.send = function send(this: XMLHttpRequest, body?: Document | XMLHttpRequestBodyInit | null) {
    const path = tracked.get(this);
    if (path && typeof body === "string" && /(?:^|&)do=send_all_serdata(?:&|$)/.test(body) && !/(?:^|&)savetemp=/.test(body)) {
      this.addEventListener("load", () => {
        try {
          if (this.status !== 200 || (this.responseType !== "" && this.responseType !== "text")) return;
          const text = this.responseText;
          if (!text || text.length > MAX_XHR_TEXT) return;
          const message: XhrResultMessage = { source: XHR_MESSAGE_SOURCE, type: XHR_MESSAGE_TYPE, path, status: this.status, responseText: text };
          win.postMessage(message, win.location.origin);
        } catch {
          /* never break the site */
        }
      });
    }
    return originalSend.call(this, body);
  };
}
