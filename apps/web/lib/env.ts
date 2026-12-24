// Environment access. Nothing here throws at import time, so `next build` works
// without secrets; server getters throw the first time a request actually needs
// a missing variable.

const DEFAULT_SITE_URL = "https://nmt-arena.fun";

export class MissingEnvError extends Error {
  constructor(names: string[]) {
    super(`Missing required environment variable(s): ${names.join(", ")}`);
    this.name = "MissingEnvError";
  }
}

function stripTrailingSlash(value: string) {
  return value.replace(/\/+$/, "");
}

export function getPublicEnv() {
  return {
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
    apiUrl: process.env.NEXT_PUBLIC_API_URL ?? DEFAULT_SITE_URL,
    turnstileSiteKey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "",
    // Canonical public origin (no trailing slash). Used to build auth redirects so they never
    // leak the standalone server's internal bind host (0.0.0.0) into the browser.
    siteUrl: stripTrailingSlash(process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL || ""),
    gaId: process.env.NEXT_PUBLIC_GA_ID ?? "",
    googleAdsId: process.env.NEXT_PUBLIC_GOOGLE_ADS_ID ?? "",
    kofiUrl: process.env.NEXT_PUBLIC_KOFI_URL ?? "",
    // The self-hosted stack has no Supabase Realtime service; subscribing anyway makes the
    // client retry a failing websocket forever. Opt in only where Realtime is deployed.
    realtimeEnabled: process.env.NEXT_PUBLIC_SUPABASE_REALTIME === "true"
  };
}

/** Canonical origin of the website, e.g. "https://nmt-arena.fun". */
export function getSiteOrigin() {
  const { siteUrl } = getPublicEnv();
  try {
    return new URL(siteUrl || DEFAULT_SITE_URL).origin;
  } catch {
    return DEFAULT_SITE_URL;
  }
}

export function getSupabaseAuthCookieName(supabaseUrl: string) {
  try {
    const host = new URL(supabaseUrl).hostname.split(".")[0];
    return `sb-${host}-auth-token`;
  } catch {
    return "supabase.auth.token";
  }
}

// Server-side code (route handlers, server components) may need a different
// Supabase origin than the browser - e.g. inside Docker the gateway is reachable
// as `http://gateway:8000` from the container but `http://localhost:8000` from
// the user's browser. SUPABASE_URL overrides the public URL for server calls.
export function getServerEnv() {
  const pub = getPublicEnv();
  return {
    ...pub,
    publicSupabaseUrl: pub.supabaseUrl,
    supabaseAuthCookieName: getSupabaseAuthCookieName(pub.supabaseUrl),
    supabaseUrl: process.env.SUPABASE_URL || pub.supabaseUrl,
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
    telegramBotToken: process.env.TELEGRAM_BOT_TOKEN ?? "",
    telegramAdminIds: (process.env.TELEGRAM_ADMIN_IDS ?? "").split(",").map((id) => id.trim()).filter(Boolean),
    adminResetPassword: process.env.ADMIN_RESET_PASSWORD ?? ""
  };
}

export function getServiceRoleKey() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new MissingEnvError(["SUPABASE_SERVICE_ROLE_KEY"]);
  return key;
}

/** Returns a required secret or throws (used by webhook / cron routes). */
export function requireEnv(name: "KOFI_VERIFICATION_TOKEN" | "CRON_SECRET" | "ADS_SSV_SECRET" | "REVENUECAT_WEBHOOK_SECRET") {
  const value = process.env[name];
  if (!value) throw new MissingEnvError([name]);
  return value;
}
