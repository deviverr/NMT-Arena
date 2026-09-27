import { describe, expect, it } from "vitest";
import {
  adminPromoCodeSchema,
  adminSeasonActionSchema,
  adminSeasonSchema,
  createGroupSchema,
  getBadgeProgress,
  groupJoinRequestRespondSchema,
  joinGroupSchema,
  redeemPromoCodeSchema
} from "../src";

describe("release polish schemas", () => {
  it("normalizes promo codes and constrains rewards", () => {
    expect(redeemPromoCodeSchema.parse({ code: "  beta-10 " }).code).toBe("BETA-10");

    const promo = adminPromoCodeSchema.parse({
      code: "launch_2026",
      reward: {
        coins: "250",
        cosmetic_ids: [1, 2],
        badge_slugs: ["collector"]
      },
      per_user_limit: "2",
      is_active: true
    });

    expect(promo.code).toBe("LAUNCH_2026");
    expect(promo.reward.coins).toBe(250);
    expect(promo.per_user_limit).toBe(2);
    expect(adminPromoCodeSchema.safeParse({ code: "bad space", reward: { coins: 1 } }).success).toBe(false);
    expect(adminPromoCodeSchema.safeParse({ code: "OK", reward: { coins: 1_000_001 } }).success).toBe(false);
  });

  it("validates private group and approval flows", () => {
    expect(createGroupSchema.parse({ name: "Фізика 2026" })).toMatchObject({
      group_type: "general",
      privacy: "public",
      join_mode: "invite_code"
    });
    expect(createGroupSchema.parse({ name: "Клас 11-А", privacy: "private", join_mode: "approval" })).toMatchObject({
      privacy: "private",
      join_mode: "approval"
    });
    expect(joinGroupSchema.parse({ invite_code: " abcd1234 " }).invite_code).toBe("abcd1234");
    expect(groupJoinRequestRespondSchema.safeParse({ request_id: "not-a-uuid", action: "accept" }).success).toBe(false);
  });

  it("validates season lifecycle admin inputs", () => {
    const season = adminSeasonSchema.parse({
      slug: "nmt-2026",
      name_ua: "НМТ 2026",
      kind: "macro",
      starts_at: "2025-06-30T00:00:00.000Z",
      ends_at: "2026-06-30T23:59:59.000Z",
      status: "active",
      premium_price_coins: "500"
    });

    expect(season.premium_price_coins).toBe(500);
    expect(adminSeasonActionSchema.parse({ season_id: "00000000-0000-4000-8000-000000000001", action: "archive" }).action).toBe("archive");
    expect(adminSeasonSchema.safeParse({ ...season, slug: "NMT 2026" }).success).toBe(false);
  });
});

describe("badge progress", () => {
  it("computes and clamps progress for new release badges", () => {
    expect(getBadgeProgress("collector", { inventory_count: 4 })).toEqual({
      slug: "collector",
      current: 4,
      goal: 10,
      percent: 40
    });
    expect(getBadgeProgress("duelist", { duel_wins: 9 })).toEqual({
      slug: "duelist",
      current: 1,
      goal: 1,
      percent: 100
    });
    expect(getBadgeProgress("monthly_spark", { season_tier: 0 }).percent).toBe(0);
    expect(getBadgeProgress("f2p", { coin_only_cosmetics_owned: 7, coin_only_cosmetics_total: 8 })).toMatchObject({
      current: 7,
      goal: 8,
      percent: 88
    });
  });

  it("tracks old badge triggers without exposing secret names", () => {
    expect(getBadgeProgress("grinder", { tests_completed: 12 })).toMatchObject({ current: 12, goal: 50, percent: 24 });
    expect(getBadgeProgress("zombie", { current_streak: 3, longest_streak: 6 })).toMatchObject({ current: 6, goal: 7, percent: 86 });
    expect(getBadgeProgress("legend", { current_rank: "👑 200 з Усього" })).toMatchObject({ current: 1, goal: 1, percent: 100 });
  });
});
