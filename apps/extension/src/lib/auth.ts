import { extensionSessionSchema, type ExtensionSession } from "@nmt-arena/shared";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./config";
import { getStore, removeStore, setStore } from "./storage";

const REFRESH_MARGIN_S = 60;
const REFRESH_FAILED = "Немає зв’язку із сервером входу. Спробуй ще раз.";
let refreshing: Promise<ExtensionSession | null> | null = null;

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

export async function saveSession(raw: unknown): Promise<ExtensionSession | null> {
  const parsed = extensionSessionSchema.safeParse(raw);
  if (!parsed.success) return null;
  await setStore("session", parsed.data);
  return parsed.data;
}

export async function clearSession() {
  await removeStore("session", "me", "dashboard");
}

/**
 * Returns a session whose access token is valid for at least 60s, refreshing if needed.
 * null = not connected; throws a retryable HttpError when the refresh failed but the session is still stored.
 */
export async function getFreshSession(force = false): Promise<ExtensionSession | null> {
  const session = await getStore("session");
  if (!session) return null;
  const now = Math.floor(Date.now() / 1000);
  if (!force && session.expires_at - REFRESH_MARGIN_S > now) return session;
  refreshing ??= refresh(session).finally(() => {
    refreshing = null;
  });
  return refreshing;
}

async function refresh(session: ExtensionSession): Promise<ExtensionSession | null> {
  if (!session.refresh_token) {
    await clearSession(); // access-token-only session (beta site): reconnect on the next site visit
    return null;
  }
  let response: Response;
  try {
    response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST",
      headers: { apikey: SUPABASE_ANON_KEY, "content-type": "application/json" },
      body: JSON.stringify({ refresh_token: session.refresh_token })
    });
  } catch {
    throw new HttpError(503, REFRESH_FAILED); // offline: keep the stored session, try again later
  }
  if (response.status === 400 || response.status === 401 || response.status === 403) {
    await clearSession(); // refresh token revoked/expired → disconnected
    return null;
  }
  if (!response.ok) throw new HttpError(503, REFRESH_FAILED); // 429 / 5xx: the session is still good
  const data = (await response.json().catch(() => null)) as {
    access_token?: string;
    refresh_token?: string;
    expires_at?: number;
    expires_in?: number;
    user?: { id?: string };
  } | null;
  if (!data?.access_token || !data.refresh_token) throw new HttpError(503, REFRESH_FAILED);
  const next: ExtensionSession = {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: data.expires_at ?? Math.floor(Date.now() / 1000) + (data.expires_in ?? 3600),
    user: session.user
  };
  await setStore("session", next);
  return next;
}

/** Authenticated JSON request from the background. Refreshes 60s before expiry and retries once on 401. */
export async function apiFetch(url: string, init: RequestInit = {}): Promise<unknown> {
  let session = await getFreshSession();
  if (!session) throw new HttpError(401, "not_connected");
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const response = await fetch(url, {
      ...init,
      headers: {
        ...(init.body ? { "content-type": "application/json" } : {}),
        ...init.headers,
        authorization: `Bearer ${session.access_token}`
      }
    });
    if (response.status === 401 && attempt === 0) {
      session = await getFreshSession(true);
      if (!session) throw new HttpError(401, "not_connected");
      continue;
    }
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      const message = (body && typeof body === "object" && "error" in body && typeof body.error === "string" && body.error) || `HTTP ${response.status}`;
      throw new HttpError(response.status, message);
    }
    return body;
  }
  throw new HttpError(401, "not_connected");
}
