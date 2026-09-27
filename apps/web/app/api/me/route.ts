import { NextResponse } from "next/server";
import { getLevel, levelProgress, type MeResponse } from "@nmt-arena/shared";
import { createServiceSupabase } from "@/lib/supabase/server";
import { getRequestUser } from "@/lib/auth/request";
import { ensureProfile } from "@/lib/auth/ensure-profile";
import { extensionPreflight, withExtensionCors } from "@/lib/cors";
import { jsonError, tooManyRequests } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export const OPTIONS = extensionPreflight("GET");

// Extension (Bearer) or site (cookie). MeResponse (extension v2 contract) plus the
// beta live-summary profile fields (coins, level, streaks) under the same object.
export const GET = withExtensionCors("GET", async (request) => {
  const service = createServiceSupabase();
  const user = await getRequestUser(request, service);
  if (!user) return jsonError("Потрібна авторизація", 401);
  const limit = rateLimit(`me:${user.id}`, 60, 60);
  if (!limit.ok) return tooManyRequests(limit.retryAfterSeconds);

  await ensureProfile(service, user).catch(() => undefined);

  const [{ data: profile, error }, { data: sanctions, error: sanctionError }] = await Promise.all([
    service
      .from("profiles")
      .select("id, username, display_name, avatar_url, total_xp, current_rank, current_streak, longest_streak, tests_completed, coin_balance, supporter_until, streak_freezes, fair_play_enabled, terms_version, is_banned")
      .eq("id", user.id)
      .single(),
    service
      .from("active_sanctions")
      .select("kind, expires_at")
      .eq("user_id", user.id)
      .in("kind", ["ai_suspect", "cheating"])
      .order("expires_at", { ascending: false, nullsFirst: true })
      .limit(1)
  ]);
  if (error) throw error;
  if (sanctionError) throw sanctionError;

  const sanction = sanctions?.[0];
  const progress = levelProgress(profile.total_xp);
  const body: MeResponse & Record<string, unknown> = {
    id: profile.id,
    username: profile.username,
    display_name: profile.display_name,
    avatar_url: profile.avatar_url,
    total_xp: profile.total_xp,
    current_rank: profile.current_rank,
    current_streak: profile.current_streak,
    tests_completed: profile.tests_completed,
    is_supporter: !!profile.supporter_until && Date.parse(profile.supporter_until) > Date.now(),
    fair_play_enabled: profile.fair_play_enabled,
    level: getLevel(profile.total_xp),
    coin_balance: Number(profile.coin_balance ?? 0),
    active_sanction: sanction?.kind ? { kind: sanction.kind, expires_at: sanction.expires_at ?? null } : null,
    // beta extras
    longest_streak: profile.longest_streak,
    level_progress: progress,
    streak_freezes: profile.streak_freezes,
    supporter_until: profile.supporter_until,
    is_banned: profile.is_banned,
    terms_version: profile.terms_version
  };
  return NextResponse.json(body);
});
