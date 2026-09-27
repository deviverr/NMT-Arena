import { getPublicEnv } from "@/lib/env";

// Resolves the public origin for server-side redirects.
//
// Production: SITE_URL / NEXT_PUBLIC_SITE_URL is REQUIRED. Forwarded/Host headers are
// attacker-controllable (host-header poisoning → open redirects / poisoned auth links),
// so they are never trusted. Development: fall back to the Host header (never
// X-Forwarded-Host) and finally request.url.
export function getRequestOrigin(request: Request): string {
  const { siteUrl } = getPublicEnv();
  if (siteUrl) {
    try {
      return new URL(siteUrl).origin;
    } catch {
      /* fall through */
    }
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("SITE_URL (or NEXT_PUBLIC_SITE_URL) must be set in production");
  }

  const host = request.headers.get("host");
  if (host && /^[a-z0-9.-]+(:\d{1,5})?$/i.test(host)) {
    const proto = /^(localhost|127\.0\.0\.1|0\.0\.0\.0)(:|$)/.test(host) ? "http" : "https";
    return `${proto}://${host}`;
  }
  return new URL(request.url).origin;
}
