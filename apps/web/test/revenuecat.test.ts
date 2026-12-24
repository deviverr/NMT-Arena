import { describe, expect, it } from "vitest";
import { authorizationMatches, planGrant, refundOrderIds, sandboxTesters, userIdOf, webhookBodySchema, type RevenueCatEvent } from "@/lib/revenuecat";
import { buildPushPayloads, deadTokens } from "@/lib/push";

const USER = "5f0c6f0e-3c1f-4d0a-9d52-6f2d1c7a9b10";
const TESTERS = sandboxTesters(` ${USER.toUpperCase()}, other `);

function event(overrides: Partial<RevenueCatEvent> = {}): RevenueCatEvent {
  return {
    id: "evt_1",
    type: "NON_RENEWING_PURCHASE",
    app_user_id: USER,
    product_id: "fun.nmtarena.backpack.backpack_small",
    transaction_id: "2000000123",
    store: "APP_STORE",
    environment: "PRODUCTION",
    ...overrides
  };
}

describe("revenuecat webhook auth", () => {
  it("accepts bearer or bare secret, rejects others", () => {
    expect(authorizationMatches("Bearer s3cret", "s3cret")).toBe(true);
    expect(authorizationMatches("s3cret", "s3cret")).toBe(true);
    expect(authorizationMatches("Bearer nope", "s3cret")).toBe(false);
    expect(authorizationMatches(null, "s3cret")).toBe(false);
    expect(authorizationMatches("Bearer ", "")).toBe(false);
  });
});

describe("revenuecat grant planning", () => {
  it("grants one-time purchases from both stores", () => {
    expect(planGrant(event(), TESTERS)).toMatchObject({ action: "grant", kind: "backpack", provider: "app_store", userId: USER, transactionId: "2000000123" });
    expect(planGrant(event({ type: "INITIAL_PURCHASE", store: "PLAY_STORE", product_id: "fun.nmtarena.cosmetic.gold_name" }), TESTERS)).toMatchObject({
      action: "grant",
      kind: "cosmetic",
      normalizedSlug: "gold_name",
      provider: "play_store"
    });
  });

  it("ignores non-purchase events, unknown stores and products", () => {
    expect(planGrant(event({ type: "CANCELLATION" }), TESTERS).action).toBe("ignore");
    expect(planGrant(event({ store: "STRIPE" }), TESTERS).action).toBe("ignore");
    expect(planGrant(event({ product_id: "com.evil.backpack.x" }), TESTERS).action).toBe("ignore");
    expect(planGrant(event({ transaction_id: null }), TESTERS).action).toBe("ignore");
  });

  it("never grants to anonymous RevenueCat ids", () => {
    expect(planGrant(event({ app_user_id: "$RCAnonymousID:abc", original_app_user_id: null, aliases: [] }), TESTERS).action).toBe("ignore");
    expect(userIdOf(event({ app_user_id: "$RCAnonymousID:abc", aliases: ["$RCAnonymousID:abc", USER] }))).toBe(USER);
  });

  it("grants sandbox purchases to listed testers only", () => {
    expect(planGrant(event({ environment: "SANDBOX" }), new Set()).action).toBe("ignore");
    expect(planGrant(event({ environment: "SANDBOX" }), TESTERS)).toMatchObject({ action: "grant", environment: "SANDBOX" });
  });

  it("maps a refund to the stored order", () => {
    expect(refundOrderIds(event({ type: "CANCELLATION" }))).toEqual(["app_store:2000000123"]);
    expect(refundOrderIds(event({ type: "CANCELLATION", store: "PLAY_STORE", transaction_id: "b", original_transaction_id: "a" }))).toEqual(["play_store:b", "play_store:a"]);
    expect(refundOrderIds(event())).toEqual([]);
    expect(sandboxTesters("").size).toBe(0);
  });

  it("validates the payload envelope", () => {
    expect(webhookBodySchema.safeParse({ event: event() }).success).toBe(true);
    expect(webhookBodySchema.safeParse({ event: { type: "X" } }).success).toBe(false);
  });
});

describe("expo push helpers", () => {
  it("builds payloads with a deep link", () => {
    const [p] = buildPushPayloads(["ExponentPushToken[a]"], { title: "T", body: "B", link: "/duels" });
    expect(p).toMatchObject({ to: "ExponentPushToken[a]", title: "T", body: "B", data: { link: "/duels" } });
  });

  it("collects unregistered device tokens", () => {
    expect(deadTokens(["a", "b"], [{ status: "ok" }, { status: "error", details: { error: "DeviceNotRegistered" } }])).toEqual(["b"]);
  });
});
