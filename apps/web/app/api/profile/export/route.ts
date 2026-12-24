import { NextResponse } from "next/server";
import { createServiceSupabase } from "@/lib/supabase/server";
import { getRequestUser } from "@/lib/auth/request";
import { jsonError, serverError, tooManyRequests } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/** GDPR-style export of the caller's own data (integrity internals excluded). */
export async function GET(request: Request) {
  try {
    const user = await getRequestUser(request);
    if (!user) return jsonError("Потрібна авторизація", 401);
    const limit = rateLimit(`profile:export:${user.id}`, 5, 3600);
    if (!limit.ok) return tooManyRequests(limit.retryAfterSeconds);

    const s = createServiceSupabase();
    const id = user.id;
    const results = await Promise.all([
      s.from("profiles").select("id, username, display_name, avatar_url, bio, school, college, city, region, country, discord_username, instagram_handle, telegram_handle, show_socials, fair_play_enabled, email_notifications, coin_balance, total_xp, current_rank, current_streak, longest_streak, last_active_date, tests_completed, streak_freezes, supporter_until, terms_accepted_at, terms_version, birth_year, parental_consent, created_at, updated_at").eq("id", id).maybeSingle(),
      s.from("test_sessions")
        .select("id, created_at, test_key, subject_id, source_site, source_url, score, total_questions, score_percent, time_spent_seconds, xp_earned, xp_multiplier, integrity_score, review_status, is_flagged")
        .eq("user_id", id).order("created_at"),
      s.from("test_attempts").select("id, test_key, started_at, consumed_at, session_id, client_version, browser, fair_play").eq("user_id", id).order("started_at"),
      s.from("xp_events").select("amount, reason, session_id, created_at").eq("user_id", id).order("created_at"),
      s.from("user_badges").select("earned_at, badge_definitions(slug, name_ua)").eq("user_id", id),
      s.from("user_quest_progress").select("quest_id, progress, goal, is_completed, completed_at, period_start").eq("user_id", id),
      s.from("daily_challenge_completions").select("challenge_id, score_percent, xp_earned, completed_at").eq("user_id", id),
      s.from("friends").select("requester_id, addressee_id, status, created_at").or(`requester_id.eq.${id},addressee_id.eq.${id}`),
      s.from("group_members").select("group_id, role, joined_at").eq("user_id", id),
      s.from("user_sanctions").select("kind, starts_at, expires_at, revoked_at, xp_penalty").eq("user_id", id).in("kind", ["ai_suspect", "cheating"]),
      s.from("donations").select("provider, amount, currency, supporter_days, created_at").eq("user_id", id),
      s.from("coin_events").select("amount, reason, session_id, created_at").eq("user_id", id).order("created_at"),
      s.from("purchases").select("kind, ref_id, price_uah, coin_amount, status, created_at, paid_at").eq("user_id", id).order("created_at"),
      s.from("user_cosmetics").select("cosmetic_id, acquired_at, source").eq("user_id", id),
      s.from("notifications").select("type, title, body, link, is_read, created_at").eq("user_id", id).order("created_at"),
      s.from("user_season_progress").select("season_id, xp_in_season, claimed_tiers").eq("user_id", id)
    ]);
    for (const r of results) if (r.error) throw r.error;
    const [profile, sessions, attempts, xp, badges, quests, challenges, friends, groups, sanctions, donations, coins, purchases, cosmetics, notifications, seasons] = results;

    const body = {
      exported_at: new Date().toISOString(),
      account: { id, email: user.email ?? null, created_at: user.created_at, providers: user.app_metadata?.providers ?? [] },
      profile: profile.data,
      test_sessions: sessions.data,
      test_attempts: attempts.data,
      xp_events: xp.data,
      badges: badges.data,
      quest_progress: quests.data,
      daily_challenges: challenges.data,
      friends: friends.data,
      groups: groups.data,
      sanctions: sanctions.data,
      donations: donations.data,
      coin_events: coins.data,
      purchases: purchases.data,
      cosmetics: cosmetics.data,
      notifications: notifications.data,
      season_progress: seasons.data
    };
    return new NextResponse(JSON.stringify(body, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="nmt-arena-export-${new Date().toISOString().slice(0, 10)}.json"`,
        "Cache-Control": "no-store"
      }
    });
  } catch (error) {
    return serverError("profile/export", error);
  }
}
