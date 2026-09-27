import { describe, expect, it } from "vitest";
import {
  constantTimeEquals,
  extendSupporterUntil,
  parseKofiForm,
  streakFreezesAfter,
  supporterDaysFor,
  usernameCandidates
} from "@/lib/kofi";

const base = {
  verification_token: "tok",
  message_id: "m1",
  kofi_transaction_id: "tx-1",
  type: "Donation",
  is_public: true,
  from_name: "Olena",
  message: "for @olena_2008",
  amount: "3.00",
  currency: "usd",
  email: "a@b.c",
  is_subscription_payment: false,
  is_first_subscription_payment: false,
  tier_name: null
};

describe("parseKofiForm", () => {
  it("parses the data field", () => {
    const form = new URLSearchParams({ data: JSON.stringify(base) });
    const result = parseKofiForm(form);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.payload.amount).toBe(3);
      expect(result.payload.currency).toBe("USD");
    }
  });
  it("rejects missing / malformed data", () => {
    expect(parseKofiForm(new URLSearchParams()).ok).toBe(false);
    expect(parseKofiForm(new URLSearchParams({ data: "{" })).ok).toBe(false);
    expect(parseKofiForm(new URLSearchParams({ data: JSON.stringify({ ...base, type: "Nope" }) })).ok).toBe(false);
    expect(parseKofiForm(new URLSearchParams({ data: JSON.stringify({ ...base, amount: "abc" }) })).ok).toBe(false);
  });
});

describe("supporter math", () => {
  it("gives 30 days per ~3 USD with 30 minimum", () => {
    expect(supporterDaysFor(3, "USD")).toBe(30);
    expect(supporterDaysFor(1, "EUR")).toBe(30);
    expect(supporterDaysFor(9, "GBP")).toBe(90);
    expect(supporterDaysFor(10, "USD")).toBe(90);
    expect(supporterDaysFor(1200, "UAH")).toBe(300);
    expect(supporterDaysFor(50, "UAH")).toBe(30);
    expect(supporterDaysFor(500, "JPY")).toBe(30);
    expect(supporterDaysFor(0, "USD")).toBe(0);
    expect(supporterDaysFor(-5, "USD")).toBe(0);
  });
  it("grants streak freezes capped at 5", () => {
    expect(streakFreezesAfter(0, 30)).toBe(1);
    expect(streakFreezesAfter(2, 90)).toBe(5);
    expect(streakFreezesAfter(4, 300)).toBe(5);
    expect(streakFreezesAfter(1, 29)).toBe(1);
  });
  it("extends supporter_until from max(now, current)", () => {
    const now = new Date("2026-01-01T00:00:00Z");
    expect(extendSupporterUntil(null, 30, now)).toBe("2026-01-31T00:00:00.000Z");
    expect(extendSupporterUntil("2025-01-01T00:00:00Z", 30, now)).toBe("2026-01-31T00:00:00.000Z");
    expect(extendSupporterUntil("2026-02-01T00:00:00Z", 30, now)).toBe("2026-03-03T00:00:00.000Z");
  });
});

describe("usernameCandidates", () => {
  it("prefers @mentions and ignores plain words", () => {
    expect(usernameCandidates("Thanks! for @olena_2008 please")).toEqual(["olena_2008"]);
    expect(usernameCandidates("keep going guys")).toEqual([]);
    expect(usernameCandidates("ivan_k")).toEqual(["ivan_k"]);
    expect(usernameCandidates("olena")).toEqual(["olena"]);
    expect(usernameCandidates(null)).toEqual([]);
  });
});

describe("constantTimeEquals", () => {
  it("compares strings", () => {
    expect(constantTimeEquals("abc", "abc")).toBe(true);
    expect(constantTimeEquals("abc", "abd")).toBe(false);
    expect(constantTimeEquals("abc", "abcd")).toBe(false);
  });
});
