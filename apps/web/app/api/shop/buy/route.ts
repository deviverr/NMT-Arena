import { NextResponse } from "next/server";
import { buyCosmeticSchema } from "@nmt-arena/shared";
import { createServerSupabase, createServiceSupabase } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { capture, AnalyticsEvent } from "@/lib/analytics";

const ERROR_MESSAGES: Record<string, string> = {
  not_found: "Косметику не знайдено",
  not_for_coins: "Цей предмет не можна купити за гривеньки",
  already_owned: "У вас вже є цей предмет",
  insufficient_funds: "Недостатньо гривеньок"
};

// Buy a cosmetic with virtual coins. Authenticated via session cookie; the actual
// spend + grant runs atomically inside the buy_cosmetic_with_coins() definer RPC.
export async function POST(request: Request) {
  const supabase = createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Потрібна авторизація" }, { status: 401 });

  if (!rateLimit(`shop:buy:${auth.user.id}`, 20, 60).ok) {
    return NextResponse.json({ error: "Забагато запитів" }, { status: 429 });
  }

  const body = buyCosmeticSchema.safeParse(await request.json());
  if (!body.success) return NextResponse.json({ error: "Некоректні дані" }, { status: 400 });

  const service = createServiceSupabase();
  const { data: result, error } = await service.rpc("buy_cosmetic_with_coins", {
    p_user_id: auth.user.id,
    p_cosmetic_id: body.data.cosmetic_id
  });
  if (error) return NextResponse.json({ error: "Не вдалося завершити покупку" }, { status: 400 });

  if (result !== "ok") {
    return NextResponse.json({ error: ERROR_MESSAGES[result ?? ""] ?? "Не вдалося завершити покупку" }, { status: 400 });
  }

  const { data: profile } = await service.from("profiles").select("coin_balance").eq("id", auth.user.id).single();
  await service.from("inventory_events").insert({
    user_id: auth.user.id,
    event_type: "cosmetic",
    title_ua: "Покупка в крамниці",
    cosmetic_id: body.data.cosmetic_id,
    metadata: { method: "coins" }
  });

  void capture(AnalyticsEvent.cosmeticPurchased, {
    distinctId: auth.user.id,
    properties: { cosmetic_id: body.data.cosmetic_id, method: "coins" }
  });

  return NextResponse.json({ ok: true, coin_balance: profile?.coin_balance ?? 0 });
}
