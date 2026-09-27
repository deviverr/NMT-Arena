import { defineContentScript } from "wxt/utils/define-content-script";
import { extensionSessionSchema } from "@nmt-arena/shared";
import { browser } from "wxt/browser";
import { send } from "../lib/runtime";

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
        const response = await fetch("/api/extension/session", { credentials: "same-origin", cache: "no-store" });
        if (!response.ok || response.status === 204) {
          announce(false, reason);
          return;
        }
        const parsed = extensionSessionSchema.safeParse(normalizeSession(await response.json()));
        if (!parsed.success) {
          announce(false, reason);
          return;
        }
        const reply = await send({ type: "auth:session", session: parsed.data });
        announce(Boolean(reply?.ok), reason, parsed.data.user.username);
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

/**
 * Accepts the contract shape `{ access_token, refresh_token, expires_at, user: { id, username } }`
 * and, for compatibility with the beta site, `{ authed: true, token, userId }` (no refresh token:
 * the extension reconnects on the next site visit once the access token expires).
 */
function normalizeSession(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const contract = raw as { refresh_token?: unknown };
  if (typeof contract.refresh_token === "string" && contract.refresh_token.length > 0) return raw;
  const beta = raw as { authed?: unknown; token?: unknown; userId?: unknown; username?: unknown };
  if (beta.authed === true && typeof beta.token === "string" && typeof beta.userId === "string") {
    return {
      access_token: beta.token,
      refresh_token: "",
      expires_at: jwtExp(beta.token) ?? Math.floor(Date.now() / 1000) + 3000,
      user: { id: beta.userId, username: typeof beta.username === "string" ? beta.username : "" }
    };
  }
  return raw;
}

function jwtExp(token: string): number | null {
  try {
    const payload = JSON.parse(atob((token.split(".")[1] ?? "").replace(/-/g, "+").replace(/_/g, "/"))) as { exp?: unknown };
    return typeof payload.exp === "number" && Number.isInteger(payload.exp) ? payload.exp : null;
  } catch {
    return null;
  }
}
