import { defineContentScript } from "wxt/utils/define-content-script";
import { MAX_XHR_TEXT, XHR_MESSAGE_SOURCE, XHR_MESSAGE_TYPE, ZNO_RESULT_PATH_RE, type XhrResultMessage } from "../lib/xhr";

/**
 * MAIN-world tap on zno.osvita.ua's own jQuery XHR (supported: Chrome 111+, Firefox 128+, Safari 18+;
 * older engines ignore `world` and this script becomes a harmless no-op in the isolated world, the
 * DOM parser then does the work). It only forwards the response of the "finish test" POST
 * (`do=send_all_serdata` to /users/znotest/ or /users/znotest/tag/) to the isolated content script.
 * No extension APIs are available here and nothing leaves the page.
 */
export default defineContentScript({
  matches: ["https://zno.osvita.ua/*"],
  runAt: "document_start",
  world: "MAIN",
  main() {
    const proto = XMLHttpRequest.prototype;
    const tracked = new WeakMap<XMLHttpRequest, string>();
    const originalOpen = proto.open;
    const originalSend = proto.send;

    proto.open = function open(this: XMLHttpRequest, method: string, url: string | URL, ...rest: unknown[]) {
      try {
        const u = new URL(String(url), location.href);
        if (method.toUpperCase() === "POST" && u.origin === location.origin && ZNO_RESULT_PATH_RE.test(u.pathname)) tracked.set(this, u.pathname);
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
            window.postMessage(message, location.origin);
          } catch {
            /* never break the site */
          }
        });
      }
      return originalSend.call(this, body);
    };
  }
});
