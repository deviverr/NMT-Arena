import { extensionSessionSchema, type ExtensionSession } from "@nmt-arena/shared";

/**
 * Exchanges the site's cookie session for the extension's own tokens.
 * null = signed out, refused or an unexpected answer; throws when the site can't be reached.
 */
export async function fetchSiteSession(url: string, credentials: "same-origin" | "include"): Promise<ExtensionSession | null> {
  const response = await fetch(url, { credentials, cache: "no-store" });
  if (!response.ok || response.status === 204) return null;
  const parsed = extensionSessionSchema.safeParse(normalizeSession(await response.json()));
  return parsed.success ? parsed.data : null;
}

/**
 * Accepts the contract shape `{ access_token, refresh_token, expires_at, user: { id, username } }`
 * and, for compatibility with the beta site, `{ authed: true, token, userId }` (no refresh token:
 * the extension reconnects on the next site visit once the access token expires).
 */
function normalizeSession(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const contract = raw as { refresh_token?: unknown };
  if (typeof contract.refresh_token === "string") return raw; // empty = access token only (too many connections in an hour)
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
