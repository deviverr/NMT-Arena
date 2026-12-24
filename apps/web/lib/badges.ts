import type { ServiceClient } from "@/lib/supabase/server";
import { kyivDayStart, kyivHour } from "@/lib/kyiv";

export const LEGEND_RANK = "👑 200 з Усього";

export type BadgeContext = {
  userId: string;
  sessionId: string;
  now: Date;
  scorePercent: number;
  totalQuestions: number;
  serverSeconds: number;
  minSeconds: number;
  testsCompleted: number;
  currentStreak: number;
  currentRank: string;
  dailyChallengeWon: boolean;
};

/** Pure rules that only need the session context. */
export function immediateBadgeSlugs(ctx: BadgeContext): Set<string> {
  const slugs = new Set<string>();
  const hour = kyivHour(ctx.now);
  if (ctx.testsCompleted >= 1) slugs.add("first_test");
  if (ctx.testsCompleted >= 50) slugs.add("grinder");
  if (ctx.scorePercent >= 95 && ctx.totalQuestions >= 20) slugs.add("excellent");
  if (ctx.scorePercent >= 90 && ctx.serverSeconds >= ctx.minSeconds && ctx.serverSeconds < ctx.totalQuestions * 30) {
    slugs.add("speed_demon");
  }
  if (ctx.currentStreak >= 7) slugs.add("zombie");
  if (ctx.dailyChallengeWon) slugs.add("olympian");
  if (ctx.currentRank === LEGEND_RANK) slugs.add("legend");
  if (hour >= 0 && hour < 4) slugs.add("night_owl");
  if (hour === 3) slugs.add("ghost");
  return slugs;
}

/** Late night = 23:00–04:59 Kyiv time. */
export function isLateNight(date: Date) {
  const hour = kyivHour(date);
  return hour >= 23 || hour < 5;
}

/**
 * Evaluates and awards badges for a counted session. Returns awarded slugs.
 * Insert errors other than unique violations are raised, not swallowed.
 */
export async function awardBadges(service: ServiceClient, ctx: BadgeContext): Promise<string[]> {
  const [{ data: definitions, error: defError }, { data: owned, error: ownedError }] = await Promise.all([
    service.from("badge_definitions").select("id, slug, xp_reward"),
    service.from("user_badges").select("badge_id").eq("user_id", ctx.userId)
  ]);
  if (defError) throw defError;
  if (ownedError) throw ownedError;

  const ownedIds = new Set((owned ?? []).map((row) => row.badge_id));
  const pending = (definitions ?? []).filter((badge) => !ownedIds.has(badge.id));
  if (pending.length === 0) return [];
  const pendingSlugs = new Set(pending.map((badge) => badge.slug));

  const earned = immediateBadgeSlugs(ctx);

  if (pendingSlugs.has("coffee_gone")) {
    const { count, error } = await service
      .from("test_sessions")
      .select("id", { count: "exact", head: true })
      .eq("user_id", ctx.userId)
      .gt("xp_multiplier", 0)
      .gte("created_at", kyivDayStart(ctx.now).toISOString());
    if (error) throw error;
    if ((count ?? 0) >= 5) earned.add("coffee_gone");
  }

  if (pendingSlugs.has("parents_dont_know")) {
    const since = new Date(ctx.now.getTime() - 7 * 24 * 3600 * 1000).toISOString();
    const { data, error } = await service
      .from("test_sessions")
      .select("created_at")
      .eq("user_id", ctx.userId)
      .gt("xp_multiplier", 0)
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw error;
    const late = (data ?? []).filter((row) => row.created_at && isLateNight(new Date(row.created_at))).length;
    if (late >= 3) earned.add("parents_dont_know");
  }

  if (pendingSlugs.has("top_100")) {
    const { data, error } = await service
      .from("leaderboard_global")
      .select("global_rank, total_xp")
      .eq("id", ctx.userId)
      .maybeSingle();
    if (error) throw error;
    if (data && (data.total_xp ?? 0) > 0 && (data.global_rank ?? Infinity) <= 100) earned.add("top_100");
  }

  if (pendingSlugs.has("duelist")) {
    const { count, error } = await service.from("duels").select("id", { count: "exact", head: true }).eq("winner_id", ctx.userId);
    if (error) throw error;
    if ((count ?? 0) >= 1) earned.add("duelist");
  }

  if (pendingSlugs.has("collector")) {
    const { count, error } = await service.from("inventory_events").select("id", { count: "exact", head: true }).eq("user_id", ctx.userId);
    if (error) throw error;
    if ((count ?? 0) >= 10) earned.add("collector");
  }

  if (pendingSlugs.has("monthly_spark")) {
    const { count, error } = await service
      .from("user_season_progress")
      .select("id", { count: "exact", head: true })
      .eq("user_id", ctx.userId)
      .neq("claimed_tiers", "[]");
    if (error) throw error;
    if ((count ?? 0) >= 1) earned.add("monthly_spark");
  }

  const awarded: string[] = [];
  for (const badge of pending) {
    if (!earned.has(badge.slug)) continue;
    const { error } = await service.from("user_badges").insert({ user_id: ctx.userId, badge_id: badge.id });
    if (error) {
      if (error.code === "23505") continue; // awarded concurrently
      throw error;
    }
    awarded.push(badge.slug);
    const reward = badge.xp_reward ?? 0;
    if (reward > 0) {
      const { error: xpError } = await service.rpc("award_xp", {
        p_user_id: ctx.userId,
        p_amount: reward,
        p_reason: "badge_earned",
        p_session_id: ctx.sessionId
      });
      if (xpError) throw xpError;
    }
  }
  return awarded;
}
