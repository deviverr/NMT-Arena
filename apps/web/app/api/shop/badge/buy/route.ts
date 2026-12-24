import { NextResponse } from "next/server";
import { buyBadgeSchema } from "@nmt-arena/shared";
import { createServerSupabase, createServiceSupabase } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";

const DONOR_F2P_PRICE = 1_000_000;

export async function POST(request: Request) {
  const supabase = createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Потрібна авторизація" }, { status: 401 });

  if (!rateLimit(`badge:buy:${auth.user.id}`, 10, 60).ok) {
    return NextResponse.json({ error: "Забагато запитів" }, { status: 429 });
  }

  const body = buyBadgeSchema.safeParse(await request.json().catch(() => null));
  if (!body.success || body.data.badge_slug !== "f2p") return NextResponse.json({ error: "Бейдж недоступний" }, { status: 400 });

  const service = createServiceSupabase();
  const [{ data: badge }, { count: paidCount }, { data: profile }, { data: coinCosmetics }, { data: owned }] = await Promise.all([
    service.from("badge_definitions").select("id, slug, coin_price, donor_coin_price").eq("slug", "f2p").single(),
    service.from("purchases").select("id", { count: "exact", head: true }).eq("user_id", auth.user.id).eq("status", "paid"),
    service.from("profiles").select("coin_balance").eq("id", auth.user.id).single(),
    service.from("cosmetics").select("id").not("coin_price", "is", null).is("money_price_uah", null).eq("is_active", true),
    service.from("user_cosmetics").select("cosmetic_id").eq("user_id", auth.user.id)
  ]);

  if (!badge) return NextResponse.json({ error: "Бейдж не налаштовано" }, { status: 404 });
  const { data: existingBadge } = await service
    .from("user_badges")
    .select("badge_id")
    .eq("user_id", auth.user.id)
    .eq("badge_id", badge.id)
    .maybeSingle();
  if (existingBadge) return NextResponse.json({ error: "У вас вже є цей бейдж" }, { status: 400 });

  const donor = (paidCount ?? 0) > 0;
  const price = donor ? (badge.donor_coin_price ?? DONOR_F2P_PRICE) : (badge.coin_price ?? 0);
  const ownedSet = new Set((owned ?? []).map((row) => row.cosmetic_id));
  const coinOnlyTotal = coinCosmetics?.length ?? 0;
  const coinOnlyOwned = (coinCosmetics ?? []).filter((item) => ownedSet.has(item.id)).length;

  if (!donor && coinOnlyOwned < coinOnlyTotal) {
    return NextResponse.json({ error: "Спершу збери всі прикраси за гривеньки", progress: { coinOnlyOwned, coinOnlyTotal } }, { status: 400 });
  }
  if ((profile?.coin_balance ?? 0) < price) {
    return NextResponse.json({ error: "Недостатньо гривеньок", price }, { status: 400 });
  }

  // Give first, charge second: the unique key stops a double click before any money moves.
  const { error: badgeError } = await service.from("user_badges").insert({ user_id: auth.user.id, badge_id: badge.id });
  if (badgeError?.code === "23505") return NextResponse.json({ error: "У вас вже є цей бейдж" }, { status: 400 });
  if (badgeError) return NextResponse.json({ error: "Не вдалося видати бейдж" }, { status: 500 });
  if (price > 0) {
    const { data: spent } = await service.rpc("spend_coins", { p_user_id: auth.user.id, p_amount: price, p_reason: "badge_f2p" });
    if (!spent) {
      await service.from("user_badges").delete().eq("user_id", auth.user.id).eq("badge_id", badge.id);
      return NextResponse.json({ error: "Недостатньо гривеньок", price }, { status: 400 });
    }
  }
  await service.from("inventory_events").insert({
    user_id: auth.user.id,
    event_type: "badge",
    title_ua: "F2P Легенда",
    badge_id: badge.id,
    amount_coins: price > 0 ? -price : null,
    metadata: { donor, coinOnlyOwned, coinOnlyTotal }
  });

  return NextResponse.json({ ok: true, price, donor });
}
