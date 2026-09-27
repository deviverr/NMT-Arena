import { describe, expect, it } from "vitest";
import { calculateXP, scoreIntegrity, integritySignalsSchema } from "@nmt-arena/shared";
import { composeXp, isStatisticalOutlier, median, repeatMultiplier } from "@/lib/xp-rules";
import { finalizeVerdict } from "@/lib/sessions";

describe("repeatMultiplier", () => {
  it("halves then quarters repeats", () => {
    expect(repeatMultiplier(0)).toBe(1);
    expect(repeatMultiplier(1)).toBe(0.5);
    expect(repeatMultiplier(2)).toBe(0.25);
    expect(repeatMultiplier(7)).toBe(0.25);
  });
});

describe("composeXp", () => {
  it("multiplies integrity, repeat and sanction", () => {
    expect(composeXp({ baseXp: 400, integrityStatus: "clean", integrityMultiplier: 1, priorCompletions7d: 0, hasActiveSanction: false }).xp).toBe(400);
    expect(composeXp({ baseXp: 400, integrityStatus: "reduced", integrityMultiplier: 0.5, priorCompletions7d: 1, hasActiveSanction: false }).xp).toBe(100);
    const sanctioned = composeXp({ baseXp: 400, integrityStatus: "clean", integrityMultiplier: 1, priorCompletions7d: 2, hasActiveSanction: true });
    expect(sanctioned.xp).toBe(50);
    expect(sanctioned.multiplier).toBe(0.13);
    // Sanction halving applies to clean sessions only.
    expect(composeXp({ baseXp: 400, integrityStatus: "reduced", integrityMultiplier: 0.5, priorCompletions7d: 0, hasActiveSanction: true }).xp).toBe(200);
  });
  it("voided sessions earn nothing", () => {
    const v = composeXp({ baseXp: 800, integrityStatus: "voided", integrityMultiplier: 1, priorCompletions7d: 0, hasActiveSanction: false });
    expect(v.xp).toBe(0);
    expect(v.multiplier).toBe(0);
  });
  it("composes with calculateXP", () => {
    const base = calculateXP(20, 30, 1200, 5).total; // 200 base, no speed, x1.5
    expect(base).toBe(300);
    expect(composeXp({ baseXp: base, integrityStatus: "clean", integrityMultiplier: 1, priorCompletions7d: 1, hasActiveSanction: false }).xp).toBe(150);
  });
});

describe("statistics", () => {
  it("median", () => {
    expect(median([])).toBe(0);
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
  });
  it("outlier needs >=10 sessions, >=90% and <40% of median", () => {
    expect(isStatisticalOutlier({ priorSessions: 10, medianSeconds: 1000, scorePercent: 95, serverSeconds: 300 })).toBe(true);
    expect(isStatisticalOutlier({ priorSessions: 9, medianSeconds: 1000, scorePercent: 95, serverSeconds: 300 })).toBe(false);
    expect(isStatisticalOutlier({ priorSessions: 50, medianSeconds: 1000, scorePercent: 85, serverSeconds: 300 })).toBe(false);
    expect(isStatisticalOutlier({ priorSessions: 50, medianSeconds: 1000, scorePercent: 95, serverSeconds: 450 })).toBe(false);
  });
});

describe("finalizeVerdict", () => {
  const clean = scoreIntegrity(
    integritySignalsSchema.parse({ answer_events: [{ at: 1000, question: 1 }, { at: 30000, question: 2 }] }),
    { totalQuestions: 30, serverSeconds: 1500, minSeconds: 600, scorePercent: 70 }
  );
  it("clean stays clean without extra signals", () => {
    expect(clean.status).toBe("clean");
    const f = finalizeVerdict(clean, { questionCountMismatch: false, questionCountVerified: false, statisticalOutlier: false });
    expect(f.review).toBe(false);
  });
  it("verified question mismatch reduces and forces review", () => {
    const f = finalizeVerdict(clean, { questionCountMismatch: true, questionCountVerified: true, statisticalOutlier: false });
    expect(f.verdict.status).toBe("reduced");
    expect(f.verdict.multiplier).toBe(0.5);
    expect(f.review).toBe(true);
    expect(f.reasons).toContain("question_count_mismatch");
  });
  it("statistical outlier forces review only", () => {
    const f = finalizeVerdict(clean, { questionCountMismatch: false, questionCountVerified: false, statisticalOutlier: true });
    expect(f.verdict.status).toBe("clean");
    expect(f.review).toBe(true);
  });
});
