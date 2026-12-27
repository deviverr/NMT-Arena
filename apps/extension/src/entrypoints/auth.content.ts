import { defineContentScript } from "wxt/utils/define-content-script";
import { browser } from "wxt/browser";
import { send } from "../lib/runtime";
import { fetchSiteSession } from "../lib/site-session";

/**
 * Auth bridge on the NMT Arena site. Matches are rewritten at build time to the site origin only
 * (https://nmt-arena.fun/*, plus http://localhost:3100/* in dev builds) — see wxt.config.ts.
 * The site's own cookie session is exchanged for tokens via a same-origin fetch; nothing is
 * exposed to other origins.
 */
export default defineContentScript({
  matches: ["https://nmt-arena.fun/*"],
  runAt: "document_idle",
  main() {
    let inFlight = false;

    async function connect(reason: "page" | "request" | "visit") {
      if (inFlight) return;
      inFlight = true;
      try {
        const session = await fetchSiteSession("/api/extension/session", "same-origin");
        if (!session) {
          announce(false, reason);
          return;
        }
        const reply = await send({ type: "auth:session", session });
        announce(Boolean(reply?.ok), reason, session.user.username);
      } catch {
        /* network error — try again on next visit */
      } finally {
        inFlight = false;
      }
    }

    function announce(connected: boolean, reason: string, username?: string) {
      window.postMessage(
        { type: "NMT_ARENA_EXTENSION_STATUS", connected, reason, username: connected ? username : undefined, version: extVersion() },
        location.origin
      );
      // Beta site pages listen for this simpler event.
      if (connected) window.postMessage({ type: "NMT_ARENA_EXTENSION_CONNECTED" }, location.origin);
    }

    window.addEventListener("message", (event: MessageEvent) => {
      if (event.source !== window || event.origin !== location.origin) return;
      const data = event.data as { type?: unknown } | null;
      if (data && typeof data === "object" && data.type === "NMT_ARENA_CONNECT") void connect("request");
    });

    const path = location.pathname.replace(/\/+$/, "");
    if (path === "/install" || path === "/profile/me") {
      void connect("page");
    } else {
      void send({ type: "status:get" }).then((status) => {
        if (!status?.connected) void connect("visit");
        else announce(true, "visit", status.user?.username);
      });
    }
  }
});

function extVersion() {
  try {
    return browser.runtime.getManifest().version;
  } catch {
    return undefined;
  }
}
