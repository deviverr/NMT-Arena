import { NextResponse } from "next/server";
import { storeProductId } from "@nmt-arena/shared";
import { createServiceSupabase } from "@/lib/supabase/server";
import { requireEnv } from "@/lib/env";
import { readJson, serverError } from "@/lib/http";
import { GRANT_EVENT_TYPES, authorizationMatches, planGrant, webhookBodySchema, refundOrderIds, sandboxTesters } from "@/lib/revenuecat";
import { notify } from "@/lib/notify";
import { capture, AnalyticsEvent } from "@/lib/analytics";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// RevenueCat server-to-server webhook for in-app purchases made in the iOS / Android apps.
// Items are granted only here (never by the client). The store transaction id is the
// idempotency key inside complete_store_purchase(), so retried events grant once.
// Any 2xx stops RevenueCat retrying, so events we don't act on still get 200.
export async function POST(request: Request) {
  if (!rateLimit(`revenuecat:${clientIp(request)}`, 120, 60).ok) {
    return NextResponse.json({ error: "too many requests" }, { status: 429 });
  }
  let secret: string;
  try {
    secret = requireEnv("REVENUECAT_WEBHOOK_SECRET");
  } catch (error) {
    return serverError("webhooks/revenuecat", error);
  }
  if (!authorizationMatches(request.headers.get("authorization"), secret)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const body = webhookBodySchema.safeParse(await readJson(request));
  if (!body.success) return NextResponse.json({ error: "bad request" }, { status: 400 });

  const event = body.data.event;
  const refundIds = refundOrderIds(event);
  if (refundIds.length > 0) {
    try {
      const service = createServiceSupabase();
      for (const orderId of refundIds) {
        const { data: result, error } = await service.rpc("refund_purchase", { p_order_id: orderId });
        if (error) throw error;
        if (result !== "not_found") return NextResponse.json({ ok: true, result });
      }
      console.error(`[webhooks/revenuecat] refund for an unknown order ${refundIds.join(" / ")}`);
      if (event.environment === "SANDBOX") return NextResponse.json({ ok: true, ignored: "unknown order" });
      // The purchase event may still be on its way: an error makes RevenueCat send the refund again later.
      return NextResponse.json({ error: "unknown order" }, { status: 503 });
    } catch (error) {
      return serverError("webhooks/revenuecat", error);
    }
  }

  const plan = planGrant(event, sandboxTesters());
  if (plan.action === "ignore") {
    // Money was taken but nothing is granted (or a refund was undone): someone has to look at it.
    if (event.environment !== "SANDBOX" && (GRANT_EVENT_TYPES.has(event.type) || event.type === "REFUND_REVERSED")) {
      console.error(`[webhooks/revenuecat] needs a manual check: ${event.type}, ${plan.reason}, event ${event.id}, txn ${event.transaction_id}`);
    }
    return NextResponse.json({ ok: true, ignored: plan.reason });
  }

  try {
    const service = createServiceSupabase();
    // Map the store product back to an active item via the shared id function.
    let item: { id: number; name_ua: string; price_uah: number; coin_amount: number | null } | null = null;
    if (plan.kind === "backpack") {
      const { data, error } = await service.from("coin_packs").select("id, slug, name_ua, price_uah, coin_amount").eq("is_active", true);
      if (error) throw error;
      const pack = (data ?? []).find((row) => storeProductId("backpack", row.slug) === plan.productId.split(":")[0]);
      if (pack) item = { id: pack.id, name_ua: pack.name_ua, price_uah: Number(pack.price_uah), coin_amount: pack.coin_amount };
    } else {
      const { data, error } = await service.from("cosmetics").select("id, slug, name_ua, money_price_uah").eq("is_active", true).not("money_price_uah", "is", null);
      if (error) throw error;
      const cosmetic = (data ?? []).find((row) => storeProductId("cosmetic", row.slug) === plan.productId.split(":")[0]);
      if (cosmetic) item = { id: cosmetic.id, name_ua: cosmetic.name_ua, price_uah: Number(cosmetic.money_price_uah), coin_amount: null };
    }
    if (!item) {
      // Paid by the user but no matching item: log loudly for manual fulfilment, don't retry forever.
      console.error(`[webhooks/revenuecat] no active item for ${plan.productId} (user ${plan.userId}, txn ${plan.transactionId})`);
      return NextResponse.json({ ok: true, ignored: "unknown product" });
    }

    const { data: result, error } = await service.rpc("complete_store_purchase", {
      p_user_id: plan.userId,
      p_kind: plan.kind,
      p_ref_id: item.id,
      p_price_uah: item.price_uah,
      p_coin_amount: item.coin_amount as number,
      p_provider: plan.provider,
      p_transaction_id: plan.transactionId,
      p_product_id: plan.productId,
      p_environment: plan.environment
    });
    if (error) throw error;
    if (result === "not_found") {
      console.error(`[webhooks/revenuecat] purchase for unknown user ${plan.userId} (txn ${plan.transactionId})`);
      return NextResponse.json({ ok: true, ignored: "unknown user" });
    }

    if (result === "granted") {
      const { data: purchase } = await service.from("purchases").select("id").eq("liqpay_order_id", `${plan.provider}:${plan.transactionId}`).maybeSingle();
      await service.from("inventory_events").insert({
        user_id: plan.userId,
        event_type: plan.kind === "backpack" ? "backpack" : "cosmetic",
        title_ua: plan.kind === "backpack" ? "Платний рюкзак" : "Платна косметика",
        amount_coins: item.coin_amount,
        cosmetic_id: plan.kind === "cosmetic" ? item.id : null,
        purchase_id: purchase?.id ?? null,
        metadata: { provider: plan.provider, product_id: plan.productId, environment: plan.environment }
      });
      await notify({
        userId: plan.userId,
        type: "purchase",
        title: "Покупку зараховано",
        body: plan.kind === "backpack" ? `${item.name_ua}: +${item.coin_amount ?? 0} гривеньок` : `${item.name_ua} уже в інвентарі`,
        link: "/inventory"
      });
      void capture(plan.kind === "backpack" ? AnalyticsEvent.backpackPurchased : AnalyticsEvent.cosmeticPurchased, {
        distinctId: plan.userId,
        properties: { ref_id: item.id, method: plan.provider }
      });
    }
    return NextResponse.json({ ok: true, result });
  } catch (error) {
    // 500 → RevenueCat retries with backoff; the grant is idempotent.
    return serverError("webhooks/revenuecat", error);
  }
}
