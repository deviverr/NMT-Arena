import { z } from "zod";

/**
 * App Store / Google Play product ids for real-money items. Both stores accept only
 * letters, digits, `_` and `.`, so slugs are normalised. The same function runs in the app
 * (to ask the store for products) and in the RevenueCat webhook (to map a product back to
 * a coin pack or cosmetic), so the two can never drift.
 *   backpack_small      -> fun.nmtarena.backpack.backpack_small
 *   crown-frame         -> fun.nmtarena.cosmetic.crown_frame
 */
export const STORE_PRODUCT_PREFIX = "fun.nmtarena";

export type StoreItemKind = "backpack" | "cosmetic";

export function storeProductId(kind: StoreItemKind, slug: string): string {
  return `${STORE_PRODUCT_PREFIX}.${kind}.${slug.replace(/[^A-Za-z0-9_]/g, "_").toLowerCase()}`;
}

export function parseStoreProductId(productId: string): { kind: StoreItemKind; normalizedSlug: string } | null {
  // Google Play subscriptions come as "<product>:<base-plan>"; one-time products never do.
  const id = productId.split(":")[0] ?? "";
  const match = id.match(/^fun\.nmtarena\.(backpack|cosmetic)\.([a-z0-9_]{1,80})$/);
  if (!match) return null;
  return { kind: match[1] as StoreItemKind, normalizedSlug: match[2]! };
}

export const pushTokenSchema = z.object({
  token: z.string().regex(/^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]{10,200}\]$/),
  platform: z.enum(["ios", "android"])
});

export type PushTokenInput = z.infer<typeof pushTokenSchema>;
