import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

// Rewarded ads (Google H5 Games Ad Placement API). H5 ads have no server-side
// verification callback, so the grant is protected by a short-lived, user-bound,
// single-use nonce: POST /api/ads/start issues it, POST /api/ads/reward redeems it
// only after the client reports adViewed() and a minimum watch time has elapsed.

export const AD_REWARD_COINS = 20;
export const AD_MAX_PER_DAY = 5;
export const AD_MIN_WATCH_MS = 15_000;
export const AD_NONCE_TTL_MS = 5 * 60_000;

/** Signing key: ADS_SSV_SECRET, else derived from CRON_SECRET. Empty = rewarded ads disabled. */
export function adNonceKey(): string {
  const explicit = process.env.ADS_SSV_SECRET;
  if (explicit) return explicit;
  const cron = process.env.CRON_SECRET;
  if (!cron) return "";
  return createHmac("sha256", cron).update("nmt-arena:ads-nonce:v1").digest("hex");
}

function sign(payload: string, key: string) {
  return createHmac("sha256", key).update(payload).digest("base64url");
}

/** Token: v1.<userId>.<issuedAtMs>.<nonceId>.<sig> */
export function createAdNonce(userId: string, key: string, now = Date.now()) {
  const id = randomBytes(12).toString("base64url");
  const payload = `v1.${userId}.${now}.${id}`;
  return { token: `${payload}.${sign(payload, key)}`, id, issuedAt: now };
}

export type AdNonceCheck =
  | { ok: true; id: string; issuedAt: number }
  | { ok: false; reason: "invalid" | "expired" | "too_early" };

export function verifyAdNonce(token: string | undefined, userId: string, key: string, now = Date.now()): AdNonceCheck {
  if (!key || !token || token.length > 512) return { ok: false, reason: "invalid" };
  const parts = token.split(".");
  if (parts.length !== 5 || parts[0] !== "v1") return { ok: false, reason: "invalid" };
  const [, uid, issuedRaw, id, sig] = parts as [string, string, string, string, string];
  const expected = Buffer.from(sign(`v1.${uid}.${issuedRaw}.${id}`, key));
  const provided = Buffer.from(sig);
  if (expected.length !== provided.length || !timingSafeEqual(expected, provided)) return { ok: false, reason: "invalid" };
  if (uid !== userId) return { ok: false, reason: "invalid" };
  const issuedAt = Number(issuedRaw);
  if (!Number.isFinite(issuedAt) || issuedAt > now + 5_000) return { ok: false, reason: "invalid" };
  if (now - issuedAt > AD_NONCE_TTL_MS) return { ok: false, reason: "expired" };
  if (now - issuedAt < AD_MIN_WATCH_MS) return { ok: false, reason: "too_early" };
  return { ok: true, id, issuedAt };
}

// In-memory single-use registry (single app instance); the DB replay check in the
// reward route is the durable backstop across restarts.
const usedNonces = new Map<string, number>();
export function markNonceUsed(id: string, now = Date.now()): boolean {
  for (const [key, expires] of usedNonces) if (expires < now) usedNonces.delete(key);
  if (usedNonces.has(id)) return false;
  usedNonces.set(id, now + AD_NONCE_TTL_MS * 2);
  return true;
}
export function releaseNonce(id: string) {
  usedNonces.delete(id);
}

/** Publisher id "pub-XXXX" from a client id "ca-pub-XXXX" (or already "pub-XXXX"). */
export function adsensePublisherId(client: string | undefined): string | null {
  const value = (client ?? "").trim();
  const m = value.match(/^(?:ca-)?(pub-\d{10,20})$/);
  return m ? m[1]! : null;
}
