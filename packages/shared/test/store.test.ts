import { describe, expect, it } from "vitest";
import { parseStoreProductId, pushTokenSchema, storeProductId } from "../src/store";

describe("store product ids", () => {
  it("normalises slugs to store-safe ids", () => {
    expect(storeProductId("backpack", "backpack_small")).toBe("fun.nmtarena.backpack.backpack_small");
    expect(storeProductId("cosmetic", "Crown-Frame")).toBe("fun.nmtarena.cosmetic.crown_frame");
  });

  it("round-trips through the parser", () => {
    expect(parseStoreProductId(storeProductId("cosmetic", "gold-name"))).toEqual({ kind: "cosmetic", normalizedSlug: "gold_name" });
    expect(parseStoreProductId("fun.nmtarena.backpack.backpack_large:base")).toEqual({ kind: "backpack", normalizedSlug: "backpack_large" });
  });

  it("rejects foreign or malformed ids", () => {
    expect(parseStoreProductId("com.other.backpack.x")).toBeNull();
    expect(parseStoreProductId("fun.nmtarena.season.premium")).toBeNull();
    expect(parseStoreProductId("fun.nmtarena.backpack.")).toBeNull();
  });
});

describe("push token schema", () => {
  it("accepts Expo push tokens only", () => {
    expect(pushTokenSchema.safeParse({ token: "ExponentPushToken[abcdefghijklmnop]", platform: "ios" }).success).toBe(true);
    expect(pushTokenSchema.safeParse({ token: "fcm-raw-token", platform: "android" }).success).toBe(false);
  });
});
