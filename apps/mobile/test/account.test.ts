import { describe, expect, it, vi } from "vitest";

const exchangeCodeForSession = vi.fn(async (_code: string) => ({ error: null as Error | null }));
const purchases = { configure: vi.fn(), logIn: vi.fn(), purchaseStoreProduct: vi.fn(), setLogLevel: vi.fn() };

vi.mock("react-native", () => ({ Platform: { OS: "android" } }));
vi.mock("expo-apple-authentication", () => ({}));
vi.mock("expo-crypto", () => ({}));
vi.mock("expo-web-browser", () => ({ maybeCompleteAuthSession: vi.fn() }));
vi.mock("expo-linking", () => ({ parse: (url: string) => ({ queryParams: Object.fromEntries(new URL(url).searchParams) }) }));
vi.mock("react-native-purchases", () => ({ default: purchases, LOG_LEVEL: {}, PRODUCT_CATEGORY: {}, PURCHASES_ERROR_CODE: {} }));
vi.mock("@/lib/supabase", () => ({ supabase: { auth: { exchangeCodeForSession } } }));
vi.mock("@/lib/config", () => ({ config: { revenueCatAndroidKey: "test", variant: "production" } }));

const { completeAuthRedirect } = await import("../src/lib/oauth");
const { buyStoreProduct } = await import("../src/lib/purchases");

describe("OAuth redirect", () => {
  it("exchanges a code once even when two places handle the redirect", async () => {
    const url = "nmtarena://auth-callback?code=one";
    expect(await Promise.all([completeAuthRedirect(url), completeAuthRedirect(url)])).toEqual([true, true]);
    await completeAuthRedirect(url);
    expect(exchangeCodeForSession).toHaveBeenCalledTimes(1);
    await completeAuthRedirect("nmtarena://auth-callback?code=two");
    expect(exchangeCodeForSession).toHaveBeenCalledTimes(2);
  });

  it("reports a failed exchange to both", async () => {
    exchangeCodeForSession.mockResolvedValueOnce({ error: new Error("expired") });
    const url = "nmtarena://auth-callback?code=bad";
    const results = await Promise.allSettled([completeAuthRedirect(url), completeAuthRedirect(url)]);
    expect(results.map((r) => r.status)).toEqual(["rejected", "rejected"]);
  });
});

describe("store purchases", () => {
  it("never start without the user's RevenueCat identity", async () => {
    purchases.logIn.mockRejectedValueOnce(new Error("offline"));
    expect(await buyStoreProduct({} as never, "ann")).toMatchObject({ ok: false, cancelled: false });
    expect(purchases.purchaseStoreProduct).not.toHaveBeenCalled();

    expect(await buyStoreProduct({} as never, "ann")).toEqual({ ok: true });
    expect(purchases.logIn).toHaveBeenLastCalledWith("ann");
  });
});
