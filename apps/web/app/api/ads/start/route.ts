import { NextResponse } from "next/server";
import { createServerSupabase, createServiceSupabase } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { kyivDayStart } from "@/lib/kyiv";
import { AD_MAX_PER_DAY, AD_MIN_WATCH_MS, AD_REWARD_COINS, adNonceKey, createAdNonce } from "@/lib/ads";

export const dynamic = "force-dynamic";

// Issues a signed, user-bound nonce right before a rewarded ad is shown.
export async function POST() {
  const key = adNonceKey();
  if (!key) return NextResponse.json({ error: "Рекламні винагороди недоступні" }, { status: 503 });

  const supabase = createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Потрібна авторизація" }, { status: 401 });
  const userId = auth.user.id;

  if (!rateLimit(`ads:start:${userId}`, 10, 60).ok) {
    return NextResponse.json({ error: "Забагато запитів" }, { status: 429 });
  }

  const service = createServiceSupabase();
  const { count } = await service
    .from("coin_events")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("reason", "rewarded_ad")
    .gte("created_at", kyivDayStart().toISOString());
  const remaining = Math.max(0, AD_MAX_PER_DAY - (count ?? 0));
  if (remaining === 0) return NextResponse.json({ error: "Денний ліміт реклами вичерпано", remaining: 0 }, { status: 429 });

  const nonce = createAdNonce(userId, key);
  return NextResponse.json(
    { nonce: nonce.token, min_watch_ms: AD_MIN_WATCH_MS, reward: AD_REWARD_COINS, remaining },
    { headers: { "Cache-Control": "no-store" } }
  );
}

// Lets the shop show today's remaining rewarded ads without starting one.
export async function GET() {
  const enabled = Boolean(adNonceKey());
  const supabase = createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ enabled, remaining: 0, reward: AD_REWARD_COINS });
  const service = createServiceSupabase();
  const { count } = await service
    .from("coin_events")
    .select("id", { count: "exact", head: true })
    .eq("user_id", auth.user.id)
    .eq("reason", "rewarded_ad")
    .gte("created_at", kyivDayStart().toISOString());
  return NextResponse.json(
    { enabled, remaining: Math.max(0, AD_MAX_PER_DAY - (count ?? 0)), reward: AD_REWARD_COINS },
    { headers: { "Cache-Control": "no-store" } }
  );
}
