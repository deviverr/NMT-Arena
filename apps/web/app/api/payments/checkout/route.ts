import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { paymentCheckoutSchema } from "@nmt-arena/shared";
import { createServerSupabase, createServiceSupabase } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { buildCheckout, isLiqpayConfigured } from "@/lib/payments/liqpay";
import { getSiteOrigin } from "@/lib/env";

// Creates a pending purchase and returns LiqPay checkout params for the client to POST.
// Fulfilment happens later in the verified /api/payments/callback webhook - never here.
export async function POST(request: Request) {
  if (!isLiqpayConfigured()) {
    return NextResponse.json({ error: "Оплата тимчасово недоступна" }, { status: 503 });
  }

  const supabase = createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Потрібна авторизація" }, { status: 401 });

  if (!rateLimit(`pay:checkout:${auth.user.id}`, 10, 60).ok) {
    return NextResponse.json({ error: "Забагато запитів" }, { status: 429 });
  }

  const body = paymentCheckoutSchema.safeParse(await request.json());
  if (!body.success) return NextResponse.json({ error: "Некоректні дані" }, { status: 400 });

  const service = createServiceSupabase();
  let priceUah: number;
  let coinAmount: number | null = null;
  let description: string;

  if (body.data.kind === "backpack") {
    const { data: pack } = await service.from("coin_packs").select("*").eq("id", body.data.ref_id).eq("is_active", true).single();
    if (!pack) return NextResponse.json({ error: "Рюкзак не знайдено" }, { status: 404 });
    priceUah = Number(pack.price_uah);
    coinAmount = pack.coin_amount;
    description = `НМТ Арена: ${pack.name_ua} (₴${pack.coin_amount})`;
  } else {
    const { data: cosmetic } = await service.from("cosmetics").select("*").eq("id", body.data.ref_id).eq("is_active", true).single();
    if (!cosmetic || cosmetic.money_price_uah == null) return NextResponse.json({ error: "Предмет недоступний для покупки" }, { status: 404 });
    const { data: owned } = await service.from("user_cosmetics").select("cosmetic_id").eq("user_id", auth.user.id).eq("cosmetic_id", cosmetic.id).maybeSingle();
    if (owned) return NextResponse.json({ error: "Цей предмет у тебе вже є" }, { status: 409 });
    priceUah = Number(cosmetic.money_price_uah);
    description = `НМТ Арена: ${cosmetic.name_ua}`;
  }

  const orderId = randomUUID();
  const { error } = await service.from("purchases").insert({
    user_id: auth.user.id,
    kind: body.data.kind,
    ref_id: body.data.ref_id,
    price_uah: priceUah,
    coin_amount: coinAmount,
    liqpay_order_id: orderId
  });
  if (error) return NextResponse.json({ error: "Не вдалося створити замовлення" }, { status: 400 });

  const base = getSiteOrigin();
  const checkout = buildCheckout({
    orderId,
    amountUah: priceUah,
    description,
    resultUrl: `${base}/shop?paid=1`,
    serverUrl: `${base}/api/payments/callback`
  });

  return NextResponse.json(checkout);
}
