/**
 * Returns `next` only if it is a same-origin relative path ("/foo?x=1#y"),
 * otherwise the fallback. Blocks protocol-relative ("//evil"), backslash
 * tricks ("/\\evil"), absolute URLs and control characters.
 */
export function safeNextPath(next: string | null | undefined, fallback = "/profile/me"): string {
  if (!next || typeof next !== "string") return fallback;
  if (next.length > 512) return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f\\]/.test(next)) return fallback;
  try {
    const base = "http://same-origin.invalid";
    const url = new URL(next, base);
    if (url.origin !== base) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}

/** Alias used by auth callbacks. */
export const safeRelativePath = safeNextPath;

/**
 * Where /login sends a student who is already signed in: through /callback, which also asks for
 * consent when it is missing. null = show the form, because the page was opened with an error
 * (sending those back could loop).
 */
export function signedInDestination(params: Record<string, string | string[] | undefined>): string | null {
  if (params.error || params.error_code) return null;
  const next = typeof params.next === "string" ? params.next : null;
  const query = new URLSearchParams({ source: params.source === "extension" ? "extension" : "web", next: safeNextPath(next) });
  return `/callback?${query}`;
}
