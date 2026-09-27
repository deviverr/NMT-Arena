import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabase, createServiceSupabase } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { capture, AnalyticsEvent } from "@/lib/analytics";
import { kyivDayStart } from "@/lib/kyiv";
import { AD_MAX_PER_DAY, AD_REWARD_COINS, adNonceKey, markNonceUsed, releaseNonce, verifyAdNonce } from "@/lib/ads";

export const dynamic = "force-dynamic";

const adRewardSchema = z.object({ nonce: z.string().min(10).max(512) });

// Serialises check-then-award per user so concurrent requests cannot both pass the daily cap.
// (Single app instance; award_coins' daily earn cap is the DB-side backstop.)
const userLocks = new Map<string, Promise<unknown>>();
function withUserLock<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  const prev = userLocks.get(userId) ?? Promise.resolve();
  const run = prev.catch(() => undefined).then(fn);
  const tail = run.catch(() => undefined);
  userLocks.set(userId, tail);
  void tail.then(() => {
    if (userLocks.get(userId) === tail) userLocks.delete(userId);
  });
  return run;
}

const REASON_MESSAGES = {
  invalid: "Перегляд не підтверджено",
  expired: "Час на перегляд минув — спробуй ще раз",
  too_early: "Рекламу ще не переглянуто до кінця"
} as const;

// Grants coins for an opt-in rewarded ad (Google H5 Ad Placement API). Called by the client
// only after adViewed(); requires a nonce from /api/ads/start issued ≥15 s earlier to this user.
export async function POST(request: Request) {
  const key = adNonceKey();
  if (!key) return NextResponse.json({ error: "Рекламні винагороди недоступні" }, { status: 503 });

  const supabase = createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Потрібна авторизація" }, { status: 401 });
  const userId = auth.user.id;

  if (!rateLimit(`ads:reward:${userId}`, 6, 60).ok) {
    return NextResponse.json({ error: "Забагато запитів" }, { status: 429 });
  }

  const body = adRewardSchema.safeParse(await request.json().catch(() => ({})));
  if (!body.success) return NextResponse.json({ error: "Некоректні дані" }, { status: 400 });

  const check = verifyAdNonce(body.data.nonce, userId, key);
  if (!check.ok) return NextResponse.json({ error: REASON_MESSAGES[check.reason] }, { status: 400 });
  if (!markNonceUsed(check.id)) return NextResponse.json({ error: "Цей перегляд уже зараховано" }, { status: 409 });

  return withUserLock(userId, async () => {
    try {
      return await grant(userId, check.id);
    } catch {
      releaseNonce(check.id);
      return NextResponse.json({ error: "Не вдалося нарахувати винагороду" }, { status: 500 });
    }
  });
}

async function grant(userId: string, adId: string) {
  const service = createServiceSupabase();
  // Durable replay guard: each nonce pays out once, even across restarts.
  const { count: replay } = await service
    .from("inventory_events")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("event_type", "ad_reward")
    .contains("metadata", { ad_id: adId });
  if ((replay ?? 0) > 0) return NextResponse.json({ error: "Цей перегляд уже зараховано" }, { status: 409 });

  const { count } = await service
    .from("coin_events")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("reason", "rewarded_ad")
    .gte("created_at", kyivDayStart().toISOString());
  if ((count ?? 0) >= AD_MAX_PER_DAY) {
    return NextResponse.json({ error: "Денний ліміт реклами вичерпано", remaining: 0 }, { status: 429 });
  }

  // Record the nonce first so a crash after award_coins cannot allow a replay.
  await service.from("inventory_events").insert({
    user_id: userId,
    event_type: "ad_reward",
    title_ua: "Рекламний рюкзак",
    amount_coins: AD_REWARD_COINS,
    metadata: { source: "rewarded_ad", provider: "adsense_h5", ad_id: adId }
  });
  const { data: awarded } = await service.rpc("award_coins", { p_user_id: userId, p_amount: AD_REWARD_COINS, p_reason: "rewarded_ad" });
  const earned = Number(awarded ?? 0);
  if (earned !== AD_REWARD_COINS) {
    // Daily earn cap trimmed/blocked the reward: keep the ledger honest.
    await service
      .from("inventory_events")
      .update({ amount_coins: earned })
      .eq("user_id", userId)
      .eq("event_type", "ad_reward")
      .contains("metadata", { ad_id: adId });
  }
  const { data: profile } = await service.from("profiles").select("coin_balance").eq("id", userId).single();

  void capture(AnalyticsEvent.adWatched, { distinctId: userId, properties: { coins: earned } });

  return NextResponse.json({
    ok: true,
    coins_earned: earned,
    coin_balance: profile?.coin_balance ?? 0,
    remaining: Math.max(0, AD_MAX_PER_DAY - (count ?? 0) - 1)
  });
}
