import { NextResponse } from "next/server";
import { redeemPromoCodeSchema } from "@nmt-arena/shared";
import { createServerSupabase, createServiceSupabase } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";

const MESSAGES: Record<string, string> = {
  not_found: "Промокод не знайдено",
  inactive: "Промокод вимкнено",
  not_started: "Промокод ще не активний",
  expired: "Термін дії промокоду завершився",
  depleted: "Ліміт використань промокоду вичерпано",
  already_redeemed: "Ви вже використали цей промокод"
};

export async function POST(request: Request) {
  const supabase = createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Потрібна авторизація" }, { status: 401 });

  if (!rateLimit(`promo:redeem:${auth.user.id}`, 8, 60).ok) {
    return NextResponse.json({ error: "Забагато спроб" }, { status: 429 });
  }

  const body = redeemPromoCodeSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Некоректний промокод" }, { status: 400 });

  const service = createServiceSupabase();
  const { data, error } = await service.rpc("redeem_promo_code", {
    p_user_id: auth.user.id,
    p_code: body.data.code
  });
  if (error) return NextResponse.json({ error: "Не вдалося використати промокод" }, { status: 400 });

  const result = data as { status?: string; reward?: unknown } | null;
  if (result?.status !== "ok") {
    return NextResponse.json({ error: MESSAGES[result?.status ?? ""] ?? "Промокод недоступний" }, { status: 400 });
  }

  const { data: profile } = await service.from("profiles").select("coin_balance").eq("id", auth.user.id).single();
  return NextResponse.json({ ok: true, reward: result.reward, coin_balance: profile?.coin_balance ?? 0 });
}
