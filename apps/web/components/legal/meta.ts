// Single source of truth for the terms version lives in @nmt-arena/shared (it is
// also checked by the consent API); re-exported here for the legal pages.
export { TERMS_VERSION } from "@nmt-arena/shared";

export const LEGAL_UPDATED = "27 вересня 2026 року";
export const SUPPORT_EMAIL = "support@nmt-arena.fun";
export const PRIVACY_EMAIL = "support@nmt-arena.fun";
export const KOFI_URL = "https://ko-fi.com/deviver";
/** Default Monobank jar (UAH donations); NEXT_PUBLIC_MONOBANK_JAR_URL overrides it. */
export const MONOBANK_JAR_URL = "https://send.monobank.ua/jar/8L7M9Tyvff";
/** Minimum age to consent without a parent/guardian (Ukrainian civil law: 14). */
export const CONSENT_AGE = 14;
/** Paid backpack price points (UAH) shown in the legal texts; the shop is authoritative. */
export const BACKPACK_PRICES_UAH = [49, 99, 199, 399] as const;
