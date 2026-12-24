import { z } from "zod";
import { parseStoreProductId, type StoreItemKind } from "@nmt-arena/shared";
import { constantTimeEquals } from "@/lib/secure-compare";

/**
 * RevenueCat webhook (Apple IAP + Google Play Billing) helpers. Pure functions, unit-tested.
 * Docs: https://www.revenuecat.com/docs/integrations/webhooks/event-types-and-fields
 */

/** One-time purchase events that should grant an item. Subscriptions are not sold. */
export const GRANT_EVENT_TYPES = new Set(["INITIAL_PURCHASE", "NON_RENEWING_PURCHASE"]);

const eventSchema = z.object({
  id: z.string().min(1).max(200),
  type: z.string().max(64),
  app_user_id: z.string().max(200).optional().nullable(),
  original_app_user_id: z.string().max(200).optional().nullable(),
  aliases: z.array(z.string().max(200)).max(50).optional().nullable(),
  product_id: z.string().max(200).optional().nullable(),
  original_transaction_id: z.string().max(200).optional().nullable(),
  transaction_id: z.string().max(200).optional().nullable(),
  store: z.string().max(40).optional().nullable(),
  environment: z.string().max(20).optional().nullable(),
  price_in_purchased_currency: z.number().optional().nullable(),
  currency: z.string().max(8).optional().nullable()
});

export const webhookBodySchema = z.object({ event: eventSchema });
export type RevenueCatEvent = z.infer<typeof eventSchema>;

/**
 * RevenueCat sends the Authorization header value configured in its dashboard verbatim.
 * Accept both "Bearer <secret>" and the bare secret, compared in constant time.
 */
export function authorizationMatches(header: string | null, secret: string | undefined): boolean {
  if (!secret || !header) return false;
  const bare = header.match(/^Bearer\s+(\S+)$/i)?.[1] ?? header.trim();
  return constantTimeEquals(bare, secret);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The app logs in to RevenueCat with the Supabase user id; anonymous ids ($RCAnonymousID:…) are ignored. */
export function userIdOf(event: RevenueCatEvent): string | null {
  const candidates = [event.app_user_id, event.original_app_user_id, ...(event.aliases ?? [])];
  return candidates.find((id): id is string => typeof id === "string" && UUID_RE.test(id)) ?? null;
}

export function providerOf(store: string | null | undefined): "app_store" | "play_store" | null {
  if (store === "APP_STORE") return "app_store";
  if (store === "PLAY_STORE") return "play_store";
  return null;
}

export type GrantPlan =
  | { action: "ignore"; reason: string }
  | {
      action: "grant";
      userId: string;
      kind: StoreItemKind;
      normalizedSlug: string;
      provider: "app_store" | "play_store";
      transactionId: string;
      productId: string;
      environment: "SANDBOX" | "PRODUCTION";
    };

/**
 * Sandbox purchases cost nothing, so only listed test accounts (App Review, our testers) get them.
 * REVENUECAT_SANDBOX_USER_IDS: user ids separated by commas or spaces; empty = nobody.
 */
export function sandboxTesters(raw = process.env.REVENUECAT_SANDBOX_USER_IDS): Set<string> {
  return new Set((raw ?? "").toLowerCase().split(/[\s,]+/).filter(Boolean));
}

/**
 * A refund arrives as CANCELLATION (one-time purchases have no other reason to be cancelled).
 * Returns the order ids it may refer to, in the format complete_store_purchase() stores.
 */
export function refundOrderIds(event: RevenueCatEvent): string[] {
  const provider = providerOf(event.store);
  if (event.type !== "CANCELLATION" || !provider) return [];
  return [...new Set([event.transaction_id, event.original_transaction_id])].filter(Boolean).map((id) => `${provider}:${id}`);
}

export function planGrant(event: RevenueCatEvent, testers: Set<string>): GrantPlan {
  if (!GRANT_EVENT_TYPES.has(event.type)) return { action: "ignore", reason: `event ${event.type}` };
  const environment = event.environment === "SANDBOX" ? "SANDBOX" : "PRODUCTION";
  const provider = providerOf(event.store);
  if (!provider) return { action: "ignore", reason: `store ${event.store ?? "unknown"}` };
  const product = event.product_id ? parseStoreProductId(event.product_id) : null;
  if (!product || !event.product_id) return { action: "ignore", reason: `product ${event.product_id ?? "missing"}` };
  const userId = userIdOf(event);
  if (!userId) return { action: "ignore", reason: "anonymous user" };
  if (environment === "SANDBOX" && !testers.has(userId.toLowerCase())) return { action: "ignore", reason: "sandbox user not listed" };
  if (!event.transaction_id) return { action: "ignore", reason: "missing transaction" };
  return {
    action: "grant",
    userId,
    kind: product.kind,
    normalizedSlug: product.normalizedSlug,
    provider,
    transactionId: event.transaction_id,
    productId: event.product_id,
    environment
  };
}
