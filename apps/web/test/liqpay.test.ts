import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkCallbackMatchesPurchase, isPaidStatus, signLiqpay, verifyCallback } from "@/lib/payments/liqpay";

const PUB = "sandbox_pub";
const PRIV = "sandbox_priv_secret";

function encode(payload: Record<string, unknown>) {
  const data = Buffer.from(JSON.stringify(payload)).toString("base64");
  return { data, signature: signLiqpay(data, PRIV) };
}

describe("LiqPay callback verification", () => {
  beforeEach(() => {
    process.env.LIQPAY_PUBLIC_KEY = PUB;
    process.env.LIQPAY_PRIVATE_KEY = PRIV;
    delete process.env.LIQPAY_SANDBOX;
  });
  afterEach(() => {
    delete process.env.LIQPAY_PUBLIC_KEY;
    delete process.env.LIQPAY_PRIVATE_KEY;
    delete process.env.LIQPAY_SANDBOX;
  });

  it("accepts a correctly signed payload", () => {
    const { data, signature } = encode({ order_id: "o1", status: "success", amount: 99, currency: "UAH", public_key: PUB });
    expect(verifyCallback(data, signature)?.order_id).toBe("o1");
  });

  it("rejects forged / truncated / wrong-key signatures", () => {
    const { data, signature } = encode({ order_id: "o1", status: "success" });
    expect(verifyCallback(data, signature.slice(0, -2) + "AA")).toBeNull();
    expect(verifyCallback(data, signature.slice(1))).toBeNull();
    expect(verifyCallback(data, signLiqpay(data, "attacker"))).toBeNull();
    expect(verifyCallback(data, "")).toBeNull();
  });

  it("is disabled when keys are missing", () => {
    const { data, signature } = encode({ order_id: "o1" });
    delete process.env.LIQPAY_PRIVATE_KEY;
    expect(verifyCallback(data, signature)).toBeNull();
  });

  it("treats sandbox as paid only with LIQPAY_SANDBOX=true", () => {
    expect(isPaidStatus("success")).toBe(true);
    expect(isPaidStatus("wait_accept")).toBe(true);
    expect(isPaidStatus("sandbox")).toBe(false);
    process.env.LIQPAY_SANDBOX = "true";
    expect(isPaidStatus("sandbox")).toBe(true);
    expect(isPaidStatus("failure")).toBe(false);
    expect(isPaidStatus(undefined)).toBe(false);
  });

  it("requires amount, currency and public key to match the purchase", () => {
    const purchase = { price_uah: "99.00", status: "pending" };
    expect(checkCallbackMatchesPurchase({ amount: 99, currency: "UAH", public_key: PUB }, purchase).ok).toBe(true);
    expect(checkCallbackMatchesPurchase({ amount: "99.00", currency: "uah", public_key: PUB }, purchase).ok).toBe(true);
    expect(checkCallbackMatchesPurchase({ amount: 1, currency: "UAH", public_key: PUB }, purchase)).toEqual({ ok: false, reason: "amount_mismatch" });
    expect(checkCallbackMatchesPurchase({ amount: 99, currency: "USD", public_key: PUB }, purchase)).toEqual({ ok: false, reason: "currency_mismatch" });
    expect(checkCallbackMatchesPurchase({ amount: 99, currency: "UAH", public_key: "other" }, purchase)).toEqual({ ok: false, reason: "public_key_mismatch" });
    expect(checkCallbackMatchesPurchase({ amount: "abc", currency: "UAH", public_key: PUB }, purchase).ok).toBe(false);
  });
});
