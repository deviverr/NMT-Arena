import { describe, expect, it } from "vitest";
import { calculateCoinBonus } from "../src";

describe("coin bonus calculation", () => {
  it("awards a completion reward plus a fraction of earned XP", () => {
    // 100 XP -> 5 completion + floor(100 * 0.08) = 5 + 8 = 13
    expect(calculateCoinBonus(100)).toEqual({ completion: 5, performance: 8, total: 13 });
  });

  it("caps the per-test bonus", () => {
    // 800 XP -> 5 + 64 = 69, capped to 50
    expect(calculateCoinBonus(800).total).toBe(50);
  });

  it("awards nothing when no XP was earned (e.g. flagged session)", () => {
    expect(calculateCoinBonus(0)).toEqual({ completion: 0, performance: 0, total: 0 });
  });

  it("never returns negative coins for negative input", () => {
    expect(calculateCoinBonus(-100).total).toBe(0);
  });
});
