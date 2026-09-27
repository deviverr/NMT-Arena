import { z } from "zod";

// Ko-fi webhook payload (sent as application/x-www-form-urlencoded, field `data`).
const numeric = z.union([z.number(), z.string()]).transform((value, ctx) => {
  const n = typeof value === "number" ? value : Number(String(value).replace(",", "."));
  if (!Number.isFinite(n)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "amount is not a number" });
    return z.NEVER;
  }
  return n;
});

export const kofiPayloadSchema = z.object({
  verification_token: z.string().min(1),
  message_id: z.string().optional().nullable(),
  kofi_transaction_id: z.string().min(1).max(200),
  timestamp: z.string().optional().nullable(),
  type: z.enum(["Donation", "Subscription", "Commission", "Shop Order"]),
  is_public: z.boolean().optional().default(true),
  from_name: z.string().max(200).optional().nullable(),
  message: z.string().max(2000).optional().nullable(),
  amount: numeric,
  currency: z.string().min(1).max(10).transform((c) => c.toUpperCase()),
  email: z.string().max(320).optional().nullable(),
  is_subscription_payment: z.boolean().optional().default(false),
  is_first_subscription_payment: z.boolean().optional().default(false),
  tier_name: z.string().max(200).optional().nullable()
});

export type KofiPayload = z.infer<typeof kofiPayloadSchema>;

/** Extracts and validates the JSON in the `data` form field. */
export function parseKofiForm(form: URLSearchParams | FormData): { ok: true; payload: KofiPayload } | { ok: false; error: string } {
  const raw = form.get("data");
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 20_000) return { ok: false, error: "missing data" };
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { ok: false, error: "invalid json" };
  }
  const parsed = kofiPayloadSchema.safeParse(json);
  if (!parsed.success) return { ok: false, error: "invalid payload" };
  return { ok: true, payload: parsed.data };
}

export { constantTimeEquals } from "@/lib/secure-compare";

const HARD_CURRENCIES = new Set(["USD", "EUR", "GBP"]);

/** Rough USD equivalent; null when the currency is unknown. */
export function approxUsd(amount: number, currency: string): number | null {
  const c = currency.toUpperCase();
  if (HARD_CURRENCIES.has(c)) return amount;
  if (c === "UAH") return amount / 40;
  return null;
}

/** 30 supporter days per ~3 USD, minimum 30 for any positive payment. */
export function supporterDaysFor(amount: number, currency: string): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  const usd = approxUsd(amount, currency);
  if (usd === null) return 30;
  return Math.max(30, Math.floor(usd / 3) * 30);
}

/** Extra streak freezes: +1 per 30 supporter days, total capped at 5. */
export function streakFreezesAfter(current: number, supporterDays: number, cap = 5): number {
  const add = Math.floor(Math.max(0, supporterDays) / 30);
  return Math.min(cap, Math.max(0, current) + add);
}

/** New supporter_until: extends from max(now, current). */
export function extendSupporterUntil(current: string | null | undefined, days: number, now = new Date()): string {
  const currentMs = current ? Date.parse(current) : NaN;
  const from = Number.isFinite(currentMs) && currentMs > now.getTime() ? currentMs : now.getTime();
  return new Date(from + days * 24 * 60 * 60 * 1000).toISOString();
}

const USERNAME_RE = /^[A-Za-z0-9_]{3,32}$/;

/**
 * Username candidates from a donation message: explicit "@username" mentions
 * first, then bare tokens that look like usernames (max 10 total).
 */
export function usernameCandidates(message: string | null | undefined): string[] {
  if (!message) return [];
  const out: string[] = [];
  const push = (value: string) => {
    if (USERNAME_RE.test(value) && !out.some((v) => v.toLowerCase() === value.toLowerCase())) out.push(value);
  };
  const whole = message.trim().replace(/^@/, "");
  if (USERNAME_RE.test(whole)) push(whole);
  for (const match of message.matchAll(/@([A-Za-z0-9_]{3,32})\b/g)) {
    if (match[1]) push(match[1]);
  }
  for (const token of message.split(/[^A-Za-z0-9_]+/)) {
    // Bare tokens need a digit or underscore to avoid matching ordinary words.
    if (/[0-9_]/.test(token)) push(token);
  }
  return out.slice(0, 10);
}
