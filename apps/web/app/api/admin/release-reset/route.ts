import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminUserId } from "@/lib/auth/admin";
import { verifyTelegramAdmin } from "@/lib/auth/telegram";
import { getServerEnv } from "@/lib/env";
import { createServiceSupabase, type ServiceClient } from "@/lib/supabase/server";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { constantTimeEquals } from "@/lib/secure-compare";
import { ACTIVITY_COIN_REASONS, balanceAfterReset } from "@/lib/release-reset";

export const dynamic = "force-dynamic";

const resetSchema = z.object({
  confirmation: z.literal("RESET RELEASE DATA"),
  password: z.string().min(1).max(256),
  telegramInitData: z.string().max(8192).optional()
});

const NIL = "00000000-0000-0000-0000-000000000000";

async function activityCoinsByUser(service: ServiceClient) {
  const totals = new Map<string, number>();
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await service
      .from("coin_events")
      .select("id, user_id, amount")
      .in("reason", [...ACTIVITY_COIN_REASONS])
      .gt("amount", 0)
      .order("id")
      .range(from, from + pageSize - 1);
    if (error) throw error;
    for (const row of data ?? []) totals.set(row.user_id, (totals.get(row.user_id) ?? 0) + Number(row.amount));
    if (!data || data.length < pageSize) break;
  }
  return totals;
}

// Wipes ACTIVITY-derived data only (sessions, XP, streaks, activity coins, earned badges,
// quest/season progress). Purchased coins, cosmetics, shop badges, purchases, premium
// season flags and inventory receipts are kept.
export async function POST(request: Request) {
  const { adminResetPassword } = getServerEnv();
  if (!adminResetPassword) return NextResponse.json({ error: "ADMIN_RESET_PASSWORD is not configured" }, { status: 400 });

  const limit = rateLimit(`admin:release-reset:${clientIp(request)}`, 3, 3600);
  if (!limit.ok) {
    return NextResponse.json({ error: "Забагато спроб" }, { status: 429, headers: { "retry-after": String(limit.retryAfterSeconds) } });
  }

  const body = resetSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Введіть точне підтвердження RESET RELEASE DATA" }, { status: 400 });

  const telegramUser = body.data.telegramInitData ? verifyTelegramAdmin(body.data.telegramInitData) : null;
  if (body.data.telegramInitData && !telegramUser) return NextResponse.json({ error: "Telegram admin не підтверджено" }, { status: 403 });
  const adminId = await getAdminUserId();
  if (!adminId && !telegramUser) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  // Checked after the admin gate so the password cannot be brute-forced anonymously.
  if (!constantTimeEquals(body.data.password, adminResetPassword)) {
    return NextResponse.json({ error: "Невірний пароль destructive action" }, { status: 403 });
  }

  const service = createServiceSupabase();

  // 1. Coins: subtract what was earned through activity, keep purchased/gifted coins.
  const earned = await activityCoinsByUser(service);
  for (const [userId, amount] of earned) {
    const { data: profile, error } = await service.from("profiles").select("coin_balance").eq("id", userId).maybeSingle();
    if (error) return NextResponse.json({ error: "Не вдалося прочитати баланс" }, { status: 500 });
    if (!profile) continue;
    const { error: updError } = await service
      .from("profiles")
      .update({ coin_balance: balanceAfterReset(Number(profile.coin_balance ?? 0), amount) })
      .eq("id", userId);
    if (updError) return NextResponse.json({ error: "Не вдалося скинути баланс" }, { status: 500 });
  }
  {
    const { error } = await service.from("coin_events").delete().in("reason", [...ACTIVITY_COIN_REASONS]);
    if (error) return NextResponse.json({ error: "Не вдалося очистити coin_events" }, { status: 500 });
  }

  // 2. Earned badges only (shop badges such as F2P were bought with coins).
  const { data: shopBadges, error: shopBadgeError } = await service
    .from("badge_definitions")
    .select("id")
    .or("is_shop_item.eq.true,coin_price.not.is.null,donor_coin_price.not.is.null");
  if (shopBadgeError) return NextResponse.json({ error: "Не вдалося прочитати бейджі" }, { status: 500 });
  const keepBadgeIds = (shopBadges ?? []).map((b) => b.id);
  {
    let query = service.from("user_badges").delete().neq("id", NIL);
    if (keepBadgeIds.length) query = query.not("badge_id", "in", `(${keepBadgeIds.join(",")})`);
    const { error } = await query;
    if (error) return NextResponse.json({ error: "Не вдалося очистити user_badges" }, { status: 500 });
  }

  // 3. Season progress: reset XP/claims, keep has_premium.
  {
    const { error } = await service.from("user_season_progress").update({ xp_in_season: 0, claimed_tiers: [] }).neq("id", NIL);
    if (error) return NextResponse.json({ error: "Не вдалося скинути сезони" }, { status: 500 });
  }

  // 4. Pure activity tables.
  const tables = ["daily_challenge_completions", "user_quest_progress", "xp_events", "user_sanctions", "test_attempts", "test_sessions"] as const;
  for (const table of tables) {
    const { error } = await service.from(table).delete().neq("id", NIL);
    if (error) return NextResponse.json({ error: `Не вдалося очистити ${table}` }, { status: 500 });
  }

  const { error: profileError } = await service.from("profiles").update({
    total_xp: 0,
    current_rank: "🎒 Школяр",
    current_streak: 0,
    longest_streak: 0,
    last_active_date: null,
    tests_completed: 0
  }).neq("id", NIL);
  if (profileError) return NextResponse.json({ error: "Не вдалося скинути профілі" }, { status: 500 });

  await service.from("admin_audit_logs").insert({
    admin_id: adminId,
    action: "release_reset",
    metadata: {
      telegram_user_id: telegramUser?.id ?? null,
      source: telegramUser && !adminId ? "telegram" : "site",
      users_coin_adjusted: earned.size,
      kept_badge_ids: keepBadgeIds
    }
  });

  return NextResponse.json({ ok: true });
}
