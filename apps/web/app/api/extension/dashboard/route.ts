import { NextResponse } from "next/server";
import { extensionPreflight, withExtensionCors } from "@/lib/cors";
import { badges as badgeConstants, getBadgeProgress } from "@nmt-arena/shared";
import { createServiceSupabase } from "@/lib/supabase/server";
import { ensureProfile } from "@/lib/auth/ensure-profile";
import { rateLimit } from "@/lib/rate-limit";

async function handler(request: Request) {
  const authHeader = request.headers.get("authorization");
  const token = authHeader?.startsWith("Bearer ") ? authHeader.slice("Bearer ".length) : null;
  if (!token) return NextResponse.json({ error: "Потрібна авторизація" }, { status: 401 });

  const supabase = createServiceSupabase();
  const { data: userResult, error: userError } = await supabase.auth.getUser(token);
  if (userError || !userResult.user) return NextResponse.json({ error: "Сесію не підтверджено" }, { status: 401 });

  if (!rateLimit(`extension:dashboard:${userResult.user.id}`, 30, 60).ok) {
    return NextResponse.json({ error: "Забагато запитів" }, { status: 429 });
  }

  await ensureProfile(supabase, userResult.user);
  const today = new Date().toISOString().slice(0, 10);

  const [
    { data: profile },
    { data: recentSessions },
    { data: leaderboard },
    { data: badgeDefinitions },
    { data: earnedBadges },
    { data: challenge },
    { data: seasons },
    { data: seasonProgress },
    { data: seasonTiers },
    inventory,
    duels,
    { data: coinOnly },
    { data: ownedCoinOnly },
    { data: inventoryEvents }
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("username, display_name, avatar_url, total_xp, current_rank, current_streak, longest_streak, tests_completed, coin_balance")
      .eq("id", userResult.user.id)
      .single(),
    supabase
      .from("test_sessions")
      .select("id, created_at, source_site, score, total_questions, score_percent, xp_earned, time_spent_seconds, subjects(slug, name_ua, icon)")
      .eq("user_id", userResult.user.id)
      .order("created_at", { ascending: false })
      .limit(8),
    supabase
      .from("leaderboard_global")
      .select("username, display_name, total_xp, tests_completed, current_rank")
      .order("total_xp", { ascending: false })
      .limit(10),
    supabase.from("badge_definitions").select("id, slug, name_ua, description_ua, emoji, is_rare, xp_reward").order("id"),
    supabase.from("user_badges").select("badge_id, earned_at").eq("user_id", userResult.user.id),
    supabase.from("daily_challenges").select("title_ua, description_ua, min_score_percent, xp_reward, bonus_xp_for_first, subjects(name_ua, icon)").eq("date", today).maybeSingle(),
    supabase.from("seasons").select("id, slug, name_ua, kind, starts_at, ends_at").eq("is_active", true).order("kind", { ascending: false }),
    supabase.from("user_season_progress").select("season_id, xp_in_season").eq("user_id", userResult.user.id),
    supabase.from("season_tiers").select("season_id, xp_required, tier, track").eq("track", "free").order("xp_required"),
    supabase.from("inventory_events").select("id", { count: "exact", head: true }).eq("user_id", userResult.user.id),
    supabase.from("duels").select("id", { count: "exact", head: true }).eq("winner_id", userResult.user.id),
    supabase.from("cosmetics").select("id").not("coin_price", "is", null).is("money_price_uah", null).eq("is_active", true),
    supabase.from("user_cosmetics").select("cosmetic_id").eq("user_id", userResult.user.id),
    supabase.from("inventory_events").select("id, event_type, title_ua, amount_coins, created_at").eq("user_id", userResult.user.id).order("created_at", { ascending: false }).limit(8)
  ]);

  const earnedById = new Map((earnedBadges ?? []).map((row) => [row.badge_id, row.earned_at]));
  const ownedSet = new Set((ownedCoinOnly ?? []).map((row) => row.cosmetic_id));
  const progressStats = {
    ...profile,
    inventory_count: inventory.count ?? 0,
    duel_wins: duels.count ?? 0,
    coin_only_cosmetics_total: coinOnly?.length ?? 0,
    coin_only_cosmetics_owned: (coinOnly ?? []).filter((item) => ownedSet.has(item.id)).length
  };
  const badges = (badgeDefinitions ?? []).map((badge) => ({
    ...badge,
    earned_at: earnedById.get(badge.id) ?? null,
    progress: getBadgeProgress(badge.slug, progressStats)
  }));
  const activeSeasons = seasons ?? [];
  const cycle = activeSeasons.find((season) => season.kind === "macro") ?? null;
  const event = activeSeasons.find((season) => season.kind === "micro") ?? null;
  const progressBySeason = new Map((seasonProgress ?? []).map((row) => [row.season_id, Number(row.xp_in_season ?? 0)]));
  const daysLeft = (endsAt: string) => Math.max(0, Math.ceil((new Date(endsAt).getTime() - Date.now()) / 86_400_000));
  const percentElapsed = (startsAt: string, endsAt: string) => {
    const start = new Date(startsAt).getTime();
    const end = new Date(endsAt).getTime();
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0;
    return Math.min(100, Math.max(0, Math.round(((Date.now() - start) / (end - start)) * 100)));
  };
  const eventXp = event ? progressBySeason.get(event.id) ?? 0 : 0;

  return NextResponse.json({
    profile,
    recent_sessions: recentSessions ?? [],
    leaderboard: leaderboard ?? [],
    badges: badges.length > 0 ? badges : badgeConstants.map((badge) => ({ ...badge, earned_at: null })),
    inventory: {
      count: inventory.count ?? 0,
      recent: inventoryEvents ?? []
    },
    daily_challenge: challenge ?? null,
    season: {
      cycle: cycle ? {
        name_ua: cycle.name_ua,
        starts_at: cycle.starts_at,
        ends_at: cycle.ends_at,
        days_left: daysLeft(cycle.ends_at),
        percent_elapsed: percentElapsed(cycle.starts_at, cycle.ends_at)
      } : null,
      event: event ? {
        name_ua: event.name_ua,
        starts_at: event.starts_at,
        ends_at: event.ends_at,
        days_left: daysLeft(event.ends_at),
        percent_elapsed: percentElapsed(event.starts_at, event.ends_at),
        xp_in_season: eventXp,
        milestones: (seasonTiers ?? [])
          .filter((tier) => tier.season_id === event.id)
          .map((tier) => ({
            xp_required: tier.xp_required,
            label: `${tier.xp_required.toLocaleString("uk-UA")} XP`,
            reached: eventXp >= tier.xp_required
          }))
      } : null
    }
  });
}

export const OPTIONS = extensionPreflight("GET");
export const GET = withExtensionCors("GET", handler);
