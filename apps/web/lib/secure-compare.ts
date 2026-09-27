import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Constant-time string comparison. Both sides are hashed first so neither the
 * content nor the length of the secret leaks through timing.
 */
export function constantTimeEquals(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const ha = createHash("sha256").update(a, "utf8").digest();
  const hb = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(ha, hb) && a.length === b.length;
}

/** Checks `Authorization: Bearer <secret>` in constant time. Empty secrets never match. */
export function bearerMatches(request: Request, secret: string | undefined | null): boolean {
  if (!secret) return false;
  const header = request.headers.get("authorization") ?? "";
  const match = header.match(/^Bearer\s+(\S+)$/i);
  return !!match?.[1] && constantTimeEquals(match[1], secret);
}
