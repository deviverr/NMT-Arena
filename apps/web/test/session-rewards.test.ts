import { describe, expect, it } from "vitest";
import { calculateCoinBonus, integritySignalsSchema, scoreIntegrity } from "@nmt-arena/shared";
import { coinsForSession, finalizeVerdict, serialPerUser } from "@/lib/sessions";
import { composeXp, effectiveStreak, fitsInTime } from "@/lib/xp-rules";
import { balanceAfterReset } from "@/lib/release-reset";
import { AD_MIN_WATCH_MS, AD_NONCE_TTL_MS, adsensePublisherId, createAdNonce, markNonceUsed, verifyAdNonce } from "@/lib/ads";
import { bearerMatches, constantTimeEquals } from "@/lib/secure-compare";

const base = { xpAwarded: 200, status: "clean" as const, sanctioned: false, shadowBanned: false };

describe("session XP + coin composition", () => {
  it("clean accepted session: full XP and beta coin formula", () => {
    const xp = composeXp({ baseXp: 200, integrityStatus: "clean", integrityMultiplier: 1, priorCompletions7d: 0, hasActiveSanction: false });
    expect(xp.xp).toBe(200);
    expect(coinsForSession(base)).toBe(calculateCoinBonus(200).total);
  });

  it("reduced session: half XP, coins follow awarded XP", () => {
    const xp = composeXp({ baseXp: 200, integrityStatus: "reduced", integrityMultiplier: 0.5, priorCompletions7d: 0, hasActiveSanction: false });
    expect(xp.xp).toBe(100);
    expect(coinsForSession({ ...base, xpAwarded: xp.xp, status: "reduced" })).toBe(calculateCoinBonus(100).total);
  });

  it("voided / sanctioned / shadow-banned sessions earn zero coins", () => {
    expect(coinsForSession({ ...base, status: "voided" })).toBe(0);
    expect(coinsForSession({ ...base, sanctioned: true })).toBe(0);
    expect(coinsForSession({ ...base, shadowBanned: true })).toBe(0);
  });

  it("active sanction halves clean XP; repeats decay", () => {
    expect(composeXp({ baseXp: 200, integrityStatus: "clean", integrityMultiplier: 1, priorCompletions7d: 0, hasActiveSanction: true }).xp).toBe(100);
    expect(composeXp({ baseXp: 200, integrityStatus: "clean", integrityMultiplier: 1, priorCompletions7d: 1, hasActiveSanction: false }).xp).toBe(100);
    expect(composeXp({ baseXp: 200, integrityStatus: "voided", integrityMultiplier: 0, priorCompletions7d: 0, hasActiveSanction: false }).xp).toBe(0);
  });

  it("AI-tab session is voided + sanctioned; question mismatch on verified test downgrades clean", () => {
    const answers = Array.from({ length: 30 }, (_, i) => ({ at: i * 45_000, question: i }));
    const ctx = { totalQuestions: 30, serverSeconds: 1500, minSeconds: 300, scorePercent: 70 };
    const ai = scoreIntegrity(integritySignalsSchema.parse({ answer_events: answers, fair_play: true, ai_tab_switches: 3, ai_tab_ms: 60_000 }), ctx);
    expect(ai.status).toBe("voided");
    expect(ai.sanction).toBe(true);
    const clean = scoreIntegrity(integritySignalsSchema.parse({ answer_events: answers }), ctx);
    const adjusted = finalizeVerdict(clean, { questionCountMismatch: true, questionCountVerified: true, statisticalOutlier: false });
    expect(adjusted.verdict.status).toBe("reduced");
    expect(adjusted.review).toBe(true);
  });
});

describe("parallel attempts", () => {
  const at = (minutes: number) => new Date(Date.UTC(2026, 11, 24, 10, minutes));
  it("three tests opened together cannot all use the same 20 minutes", () => {
    const other = { startedAt: at(0), minSeconds: 600 };
    expect(fitsInTime({ startedAt: at(0), now: at(20), minSeconds: 600, others: [] })).toBe(true);
    expect(fitsInTime({ startedAt: at(0), now: at(20), minSeconds: 600, others: [other] })).toBe(true);
    expect(fitsInTime({ startedAt: at(0), now: at(20), minSeconds: 600, others: [other, other] })).toBe(false);
  });
  it("two results delivered late, after an outage, both count", () => {
    expect(fitsInTime({ startedAt: at(25), now: at(59), minSeconds: 600, others: [{ startedAt: at(0), minSeconds: 600 }] })).toBe(true);
  });
  it("tests done one after another count even when the attempts touch", () => {
    // Two topic tests, ~310 s each; the second opened one second before the first was stored.
    const t0 = Date.UTC(2026, 11, 24, 10, 0);
    const first = { startedAt: new Date(t0), minSeconds: 300 };
    expect(fitsInTime({ startedAt: new Date(t0 + 309_000), now: new Date(t0 + 619_000), minSeconds: 300, others: [first] })).toBe(true);
  });
  it("voids without a sanction", () => {
    const clean = { score: 100, status: "clean" as const, multiplier: 1, sanction: false, review: false, reasons: [] };
    const { verdict } = finalizeVerdict(clean, { questionCountMismatch: false, questionCountVerified: false, statisticalOutlier: false, overlapping: true });
    expect(verdict).toMatchObject({ status: "voided", multiplier: 0, sanction: false, review: true });
  });
  it("runs one user's submissions one by one and survives a failure", async () => {
    const log: string[] = [];
    const job = (name: string, ms: number, fail = false) => () =>
      new Promise<void>((resolve, reject) => {
        log.push(`${name}+`);
        setTimeout(() => {
          log.push(`${name}-`);
          if (fail) reject(new Error(name));
          else resolve();
        }, ms);
      });
    await Promise.allSettled([serialPerUser("u", job("a", 15, true)), serialPerUser("u", job("b", 1))]);
    expect(log).toEqual(["a+", "a-", "b+", "b-"]);
  });
});

describe("effective streak", () => {
  const p = (last: string | null, freezes = 0) => ({ current_streak: 12, last_active_date: last, streak_freezes: freezes });
  it("keeps a live streak, drops a broken one, honours a freeze", () => {
    expect(effectiveStreak(p("2026-12-24"), "2026-12-24")).toBe(12);
    expect(effectiveStreak(p("2026-12-23"), "2026-12-24")).toBe(12);
    expect(effectiveStreak(p("2026-12-22"), "2026-12-24")).toBe(0);
    expect(effectiveStreak(p("2026-12-22", 1), "2026-12-24")).toBe(12);
    expect(effectiveStreak(p("2026-12-01", 1), "2026-12-24")).toBe(0);
    expect(effectiveStreak(p(null), "2026-12-24")).toBe(0);
  });
});

describe("release reset keeps purchased coins", () => {
  it("subtracts only activity-earned coins, floored at 0", () => {
    expect(balanceAfterReset(500, 120)).toBe(380); // 380 bought + 120 earned
    expect(balanceAfterReset(50, 120)).toBe(0); // earned coins already spent
    expect(balanceAfterReset(300, 0)).toBe(300);
  });
});

describe("secrets", () => {
  it("constant-time compare and bearer check", () => {
    expect(constantTimeEquals("abc", "abc")).toBe(true);
    expect(constantTimeEquals("abc", "abd")).toBe(false);
    expect(constantTimeEquals("abc", "abcd")).toBe(false);
    const req = (h?: string) => new Request("http://x/", { headers: h ? { authorization: h } : {} });
    expect(bearerMatches(req("Bearer s3cret"), "s3cret")).toBe(true);
    expect(bearerMatches(req("Bearer nope"), "s3cret")).toBe(false);
    expect(bearerMatches(req(), "s3cret")).toBe(false);
    expect(bearerMatches(req("Bearer "), "")).toBe(false);
    expect(bearerMatches(req("Bearer x"), undefined)).toBe(false);
  });

  it("rewarded-ad nonce is signed, user-bound, time-boxed and single-use", () => {
    const t0 = 1_700_000_000_000;
    const { token, id } = createAdNonce("user-a", "k1", t0);
    const ready = t0 + AD_MIN_WATCH_MS;
    expect(verifyAdNonce(token, "user-a", "k1", ready)).toEqual({ ok: true, id, issuedAt: t0 });
    expect(verifyAdNonce(token, "user-a", "k1", t0 + 1000)).toEqual({ ok: false, reason: "too_early" });
    expect(verifyAdNonce(token, "user-a", "k1", t0 + AD_NONCE_TTL_MS + 1)).toEqual({ ok: false, reason: "expired" });
    expect(verifyAdNonce(token, "user-b", "k1", ready)).toEqual({ ok: false, reason: "invalid" });
    expect(verifyAdNonce(token, "user-a", "k2", ready)).toEqual({ ok: false, reason: "invalid" });
    expect(verifyAdNonce(token.replace(`${t0}`, `${t0 - 60_000}`), "user-a", "k1", ready)).toEqual({ ok: false, reason: "invalid" });
    expect(verifyAdNonce(undefined, "user-a", "k1", ready).ok).toBe(false);
    expect(markNonceUsed(id, ready)).toBe(true);
    expect(markNonceUsed(id, ready)).toBe(false);
  });

  it("ads.txt publisher id comes from the AdSense client id", () => {
    expect(adsensePublisherId("ca-pub-1234567890123456")).toBe("pub-1234567890123456");
    expect(adsensePublisherId("pub-1234567890123456")).toBe("pub-1234567890123456");
    expect(adsensePublisherId("")).toBeNull();
    expect(adsensePublisherId("ca-pub-x")).toBeNull();
  });
});
