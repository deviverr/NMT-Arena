import { NextResponse } from "next/server";
import { createServiceSupabase } from "@/lib/supabase/server";
import { checkCallbackMatchesPurchase, isPaidStatus, verifyCallback } from "@/lib/payments/liqpay";
import { capture, AnalyticsEvent } from "@/lib/analytics";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// LiqPay server-to-server webhook. LiqPay POSTs form-encoded `data` + `signature`.
// Verify the signature (constant time), then that amount / currency / public_key match the
// purchase row, then fulfil idempotently via complete_purchase(). Always 200 on a valid
// (even duplicate) callback so LiqPay stops retrying.
export async function POST(request: Request) {
  if (!rateLimit(`liqpay:${clientIp(request)}`, 60, 60).ok) {
    return NextResponse.json({ error: "too many requests" }, { status: 429 });
  }
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }
  const data = String(form.get("data") ?? "");
  const signature = String(form.get("signature") ?? "");
  if (!data || !signature) return NextResponse.json({ error: "bad request" }, { status: 400 });

  const payload = verifyCallback(data, signature);
  if (!payload || !payload.order_id) return NextResponse.json({ error: "invalid signature" }, { status: 400 });

  const service = createServiceSupabase();
  const { data: purchase, error } = await service
    .from("purchases")
    .select("id, user_id, kind, ref_id, coin_amount, price_uah, status")
    .eq("liqpay_order_id", String(payload.order_id))
    .maybeSingle();
  if (error) {
    console.error("[payments/callback] lookup failed", error.message);
    return NextResponse.json({ error: "server error" }, { status: 500 });
  }
  if (!purchase) return NextResponse.json({ error: "unknown order" }, { status: 404 });

  if (payload.status === "reversed") {
    const { error: refundError } = await service.rpc("refund_purchase", { p_order_id: String(payload.order_id) });
    if (refundError) {
      console.error("[payments/callback] refund_purchase failed", refundError.message);
      return NextResponse.json({ error: "server error" }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }

  if (!isPaidStatus(payload.status)) {
    // Record the failure but acknowledge the callback.
    await service.from("purchases").update({ status: "failed" }).eq("id", purchase.id).eq("status", "pending");
    return NextResponse.json({ ok: true });
  }

  const match = checkCallbackMatchesPurchase(payload, purchase);
  if (!match.ok) {
    console.error(`[payments/callback] rejected order ${purchase.id}: ${match.reason}`);
    return NextResponse.json({ error: "payment does not match order" }, { status: 400 });
  }

  const { data: result, error: rpcError } = await service.rpc("complete_purchase", { p_order_id: String(payload.order_id) });
  if (rpcError) {
    console.error("[payments/callback] complete_purchase failed", rpcError.message);
    return NextResponse.json({ error: "server error" }, { status: 500 });
  }
  if (result === "granted") {
    await service.from("inventory_events").insert({
      user_id: purchase.user_id,
      event_type: purchase.kind === "backpack" ? "backpack" : "cosmetic",
      title_ua: purchase.kind === "backpack" ? "Платний рюкзак" : "Платна косметика",
      amount_coins: purchase.coin_amount ?? null,
      cosmetic_id: purchase.kind === "cosmetic" ? purchase.ref_id : null,
      purchase_id: purchase.id,
      metadata: { price_uah: purchase.price_uah, liqpay_order_id: payload.order_id }
    });
    void capture(purchase.kind === "backpack" ? AnalyticsEvent.backpackPurchased : AnalyticsEvent.cosmeticPurchased, {
      distinctId: purchase.user_id,
      properties: { ref_id: purchase.ref_id, method: "money" }
    });
  }

  return NextResponse.json({ ok: true });
}
