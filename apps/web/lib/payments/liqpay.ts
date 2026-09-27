import { createHash, timingSafeEqual } from "node:crypto";

// LiqPay (PrivatBank) checkout - server-only, no SDK dependency.
// Docs: data = base64(JSON), signature = base64(sha1(private_key + data + private_key)).
// Keys are read lazily so tests (and late-bound env) work; unconfigured = payments disabled.

const CHECKOUT_URL = "https://www.liqpay.ua/api/3/checkout";

function keys() {
  return { publicKey: process.env.LIQPAY_PUBLIC_KEY || "", privateKey: process.env.LIQPAY_PRIVATE_KEY || "" };
}

export function isLiqpayConfigured() {
  const { publicKey, privateKey } = keys();
  return Boolean(publicKey && privateKey);
}

export function signLiqpay(data: string, privateKey = keys().privateKey): string {
  return createHash("sha1").update(privateKey + data + privateKey).digest("base64");
}

export type CheckoutParams = {
  orderId: string;
  amountUah: number;
  description: string;
  resultUrl: string; // where the user returns after paying
  serverUrl: string; // server-to-server callback (webhook)
};

// Builds the form fields to POST to LiqPay's checkout page.
export function buildCheckout(params: CheckoutParams): { url: string; data: string; signature: string } {
  const payload = {
    public_key: keys().publicKey,
    version: 3,
    action: "pay",
    amount: params.amountUah.toFixed(2),
    currency: "UAH",
    description: params.description,
    order_id: params.orderId,
    result_url: params.resultUrl,
    server_url: params.serverUrl
  };
  const data = Buffer.from(JSON.stringify(payload)).toString("base64");
  return { url: CHECKOUT_URL, data, signature: signLiqpay(data) };
}

export type LiqpayCallback = {
  order_id?: string;
  status?: string;
  amount?: number | string;
  currency?: string;
  public_key?: string;
  action?: string;
};

/** Constant-time signature check. Returns the decoded payload only when it matches. */
export function verifyCallback(data: string, signature: string): LiqpayCallback | null {
  if (!isLiqpayConfigured()) return null;
  if (typeof data !== "string" || typeof signature !== "string" || data.length > 64_000 || signature.length > 128) return null;
  const expected = Buffer.from(signLiqpay(data), "utf8");
  const provided = Buffer.from(signature, "utf8");
  if (expected.length !== provided.length || !timingSafeEqual(expected, provided)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, "base64").toString("utf8")) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as LiqpayCallback) : null;
  } catch {
    return null;
  }
}

// LiqPay statuses that mean money was actually received. 'sandbox' only when explicitly enabled.
const PAID = new Set(["success", "wait_accept"]);
export function isPaidStatus(status: string | undefined, sandboxAllowed = process.env.LIQPAY_SANDBOX === "true") {
  if (!status) return false;
  if (status === "sandbox") return sandboxAllowed;
  return PAID.has(status);
}

export type PurchaseForVerification = { price_uah: number | string; status: string };

/**
 * Callback must match what we asked LiqPay to charge: same merchant public key, UAH and
 * the exact purchase amount. Returns a reason code on mismatch.
 */
export function checkCallbackMatchesPurchase(
  payload: LiqpayCallback,
  purchase: PurchaseForVerification,
  publicKey = keys().publicKey
): { ok: true } | { ok: false; reason: string } {
  if (!payload.public_key || payload.public_key !== publicKey) return { ok: false, reason: "public_key_mismatch" };
  if ((payload.currency ?? "").toUpperCase() !== "UAH") return { ok: false, reason: "currency_mismatch" };
  const paid = Math.round(Number(payload.amount) * 100);
  const expected = Math.round(Number(purchase.price_uah) * 100);
  if (!Number.isFinite(paid) || paid !== expected) return { ok: false, reason: "amount_mismatch" };
  return { ok: true };
}
