import { z } from "zod";
import { subjects, ukrainianRegions } from "./constants";
import { integritySignalsSchema } from "./integrity";

const subjectSlugs = subjects.map((subject) => subject.slug) as [string, ...string[]];

export const subjectSlugSchema = z.enum(subjectSlugs);

const regionValues = [...ukrainianRegions] as [string, ...string[]];

export const emailAuthSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(72)
});

/** For case-insensitive `ilike` lookups: `_` is a wildcard there and also a legal username character. */
export const usernameLike = (username: string) => username.replace(/[%_\\]/g, (c) => `\\${c}`);
export const usernameSchema = z.string().min(3).max(32).regex(/^[A-Za-z0-9_]+$/);

export const signUpSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(72),
  username: usernameSchema,
  display_name: z.string().trim().min(1).max(60),
  accept_terms: z.literal(true)
});

const optionalShortText = z.string().trim().max(120).nullable().optional();
const handle = z.string().trim().max(64).nullable().optional();

export const profileUpdateSchema = z.object({
  display_name: z.string().trim().min(1).max(60).nullable().optional(),
  bio: z.string().trim().max(240).nullable().optional(),
  school: optionalShortText,
  college: optionalShortText,
  city: optionalShortText,
  region: z.enum(regionValues).nullable().optional(),
  discord_username: handle,
  instagram_handle: handle,
  telegram_handle: handle,
  avatar_url: z.string().url().max(500).nullable().optional(),
  email_notifications: z.boolean().optional()
});

/** The member list of a public group is visible to everyone, so a school class starts private. */
export const defaultGroupPrivacy = (groupType: string) => (groupType === "school_class" ? "private" : "public");

export const createGroupSchema = z.object({
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(240).nullable().optional(),
  group_type: z.enum(["general", "school_class", "study_group"]).default("general"),
  privacy: z.enum(["public", "private"]).optional(),
  join_mode: z.enum(["invite_code", "approval"]).default("approval")
}).transform((group) => ({ ...group, privacy: group.privacy ?? defaultGroupPrivacy(group.group_type) }));

export const joinGroupSchema = z.object({
  invite_code: z.string().trim().min(4).max(16)
});

export const groupJoinRequestRespondSchema = z.object({
  request_id: z.string().uuid(),
  action: z.enum(["accept", "decline"])
});

export const groupJoinRequestWithdrawSchema = groupJoinRequestRespondSchema.pick({ request_id: true });

export const friendRequestSchema = z.object({
  username: z.string().min(3).max(32).regex(/^[a-zA-Z0-9_]+$/)
});

export const friendRespondSchema = z.object({
  action: z.enum(["accept", "decline"])
});

export const profileSchema = z.object({
  id: z.string().uuid(),
  username: z.string().min(3).max(32).regex(/^[a-zA-Z0-9_]+$/),
  display_name: z.string().nullable().optional(),
  avatar_url: z.string().url().nullable().optional(),
  bio: z.string().max(240).nullable().optional(),
  school: z.string().nullable().optional(),
  college: z.string().nullable().optional(),
  city: z.string().nullable().optional(),
  region: z.string().nullable().optional(),
  country: z.string().default("Україна"),
  total_xp: z.number().int().nonnegative().default(0),
  current_rank: z.string().default("🎒 Школяр"),
  current_streak: z.number().int().nonnegative().default(0),
  longest_streak: z.number().int().nonnegative().default(0),
  tests_completed: z.number().int().nonnegative().default(0)
});

export type TestKeyKind = "test" | "tag" | "list" | "all";

/**
 * Parses a zno.osvita.ua test URL into a stable key:
 *   https://zno.osvita.ua/mathematics/846/                      -> "mathematics/846"        (numbered test)
 *   https://zno.osvita.ua/ukraine-history/tag-vstup_do_istoriyi/ -> "ukraine-history/tag-vstup_do_istoriyi" (topic)
 *   https://zno.osvita.ua/ukrainian/list.html                   -> "ukrainian/list"         (all questions)
 *   https://zno.osvita.ua/ukrainian/all/15/                     -> "ukrainian/all-15"       (all questions, page)
 * Topic/list keys are "dynamic": their question count is not pinned by the registry.
 */
export function parseTestKey(rawUrl: string): { key: string; section: string; id: string; kind: TestKeyKind } | null {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.hostname !== "zno.osvita.ua" && url.hostname !== "www.zno.osvita.ua") return null;
  const path = url.pathname.toLowerCase();
  let m = path.match(/^\/([a-z-]{2,40})\/(\d{1,7})(?:\/.*)?$/);
  if (m?.[1] && m[2]) return { key: `${m[1]}/${m[2]}`, section: m[1], id: m[2], kind: "test" };
  m = path.match(/^\/([a-z-]{2,40})\/tag-([a-z0-9_-]{1,120})\/?$/);
  if (m?.[1] && m[2]) return { key: `${m[1]}/tag-${m[2]}`, section: m[1], id: `tag-${m[2]}`, kind: "tag" };
  m = path.match(/^\/([a-z-]{2,40})\/list\.html$/);
  if (m?.[1]) return { key: `${m[1]}/list`, section: m[1], id: "list", kind: "list" };
  m = path.match(/^\/([a-z-]{2,40})\/all\/(\d{1,4})\/?$/);
  if (m?.[1] && m[2]) return { key: `${m[1]}/all-${m[2]}`, section: m[1], id: `all-${m[2]}`, kind: "all" };
  return null;
}

/** Topic / list keys: question sets are not fixed, so the registry never pins a count. */
export function isDynamicTestKey(key: string): boolean {
  const id = key.split("/")[1] ?? "";
  return id.startsWith("tag-") || id === "list" || id.startsWith("all-");
}

/** Canonical zno.osvita.ua URL for a test key. */
export function testKeyToUrl(key: string): string {
  const [section = "", id = ""] = key.split("/");
  if (id === "list") return `https://zno.osvita.ua/${section}/list.html`;
  if (id.startsWith("all-")) return `https://zno.osvita.ua/${section}/all/${id.slice(4)}/`;
  return `https://zno.osvita.ua/${section}/${id}/`;
}

/** Minimum realistic duration for dynamic (topic / list) tests. */
export function dynamicMinSeconds(questionCount: number) {
  return Math.max(60, questionCount * 15);
}

/** Maps zno.osvita.ua URL sections to our subject slugs. */
export const ZNO_SECTION_TO_SUBJECT: Record<string, string> = {
  ukrainian: "ukrainian",
  "ukrainian-literature": "ukrainian",
  mathematics: "math",
  "mathematics-profile": "math",
  history: "history",
  "history-of-ukraine": "history",
  "ukraine-history": "history",
  english: "english",
  biology: "biology",
  physics: "physics",
  chemistry: "chemistry",
  geography: "geography"
};

export const attemptStartSchema = z.object({
  test_url: z.string().url().max(500),
  question_count: z.number().int().min(3).max(200).optional(),
  title: z.string().max(200).optional(),
  client_version: z.string().max(32).optional(),
  browser: z.enum(["chrome", "firefox", "safari", "edge", "ios-app", "android-app", "other"]).optional(),
  fair_play: z.boolean().default(false)
});

export const attemptStartResponseSchema = z.object({
  attempt_id: z.string().uuid(),
  test_key: z.string(),
  started_at: z.string()
});

export const sessionSubmissionSchema = z.object({
  attempt_id: z.string().uuid(),
  score: z.number().int().min(0).max(200),
  total_questions: z.number().int().min(3).max(200),
  /** Client-measured time, informational only; the server uses its own clock. */
  client_time_spent_seconds: z.number().int().min(0).max(60 * 60 * 6).optional(),
  subject_slug: subjectSlugSchema.optional(),
  signals: integritySignalsSchema
}).refine((value) => value.score <= value.total_questions, { message: "score exceeds total", path: ["score"] });

export const sessionResultSchema = z.object({
  xp_earned: z.number().int(),
  new_total_xp: z.number().int(),
  rank: z.string(),
  streak: z.number().int(),
  badges_earned: z.array(z.string()),
  daily_challenge: z.object({ won: z.boolean(), xp: z.number().int(), first: z.boolean() }),
  /** гривеньки awarded for this session (0 unless accepted & unsanctioned) */
  coins_earned: z.number().int().optional(),
  new_coin_balance: z.number().int().optional(),
  level: z.number().int().optional(),
  integrity: z.object({
    status: z.enum(["clean", "reduced", "voided"]),
    score: z.number().int(),
    message: z.string(),
    sanction_until: z.string().nullable()
  }),
  /** true when this attempt was already stored and the response repeats the saved result */
  already: z.boolean().optional()
});

export const extensionSessionSchema = z.object({
  access_token: z.string(),
  refresh_token: z.string(),
  expires_at: z.number().int(),
  user: z.object({ id: z.string().uuid(), username: z.string() })
});

export const meResponseSchema = z.object({
  id: z.string().uuid(),
  username: z.string(),
  display_name: z.string().nullable(),
  avatar_url: z.string().nullable(),
  total_xp: z.number().int(),
  current_rank: z.string(),
  current_streak: z.number().int(),
  tests_completed: z.number().int(),
  is_supporter: z.boolean(),
  fair_play_enabled: z.boolean(),
  level: z.number().int(),
  coin_balance: z.number().int(),
  active_sanction: z.object({ kind: z.string(), expires_at: z.string().nullable() }).nullable()
});

export const leaderboardQuerySchema = z.object({
  subject: subjectSlugSchema.optional(),
  period: z.enum(["all", "month", "week", "today"]).default("all"),
  scope: z.enum(["country"]).default("country"),
  limit: z.coerce.number().int().min(1).max(100).default(50)
});

export const leaderboardRowSchema = z.object({
  id: z.string().uuid(),
  username: z.string(),
  display_name: z.string().nullable(),
  avatar_url: z.string().nullable(),
  total_xp: z.number(),
  current_rank: z.string(),
  current_streak: z.number(),
  tests_completed: z.number(),
  global_rank: z.number(),
  name_color_css: z.string().nullable().optional(),
  is_supporter: z.boolean().optional(),
  has_sanction: z.boolean().optional()
});

const cosmeticTypes = ["avatar_frame", "hud_theme", "name_color", "flair", "animation"] as const;

export const buyCosmeticSchema = z.object({
  cosmetic_id: z.number().int().positive()
});

export const buyBadgeSchema = z.object({
  badge_slug: z.string().min(2).max(64).regex(/^[a-z0-9_]+$/)
});

// Equip/unequip: each slot is a cosmetic id or null to clear it.
export const equipLoadoutSchema = z.object({
  avatar_frame_id: z.number().int().positive().nullable().optional(),
  hud_theme_id: z.number().int().positive().nullable().optional(),
  name_color_id: z.number().int().positive().nullable().optional(),
  flair_id: z.number().int().positive().nullable().optional()
});

export const cosmeticTypeSchema = z.enum(cosmeticTypes);

export const paymentCheckoutSchema = z.object({
  kind: z.enum(["backpack", "cosmetic"]),
  ref_id: z.number().int().positive()
});

export const redeemPromoCodeSchema = z.object({
  code: z.string().trim().min(3).max(32).transform((value) => value.toUpperCase())
});

const promoRewardSchema = z.object({
  coins: z.coerce.number().int().nonnegative().max(1_000_000).optional(),
  cosmetic_ids: z.array(z.coerce.number().int().positive()).max(25).optional(),
  badge_slugs: z.array(z.string().min(2).max(64).regex(/^[a-z0-9_]+$/)).max(25).optional()
});

export const adminPromoCodeSchema = z.object({
  code: z.string().trim().min(3).max(32).regex(/^[A-Za-z0-9_-]+$/).transform((value) => value.toUpperCase()),
  description: z.string().trim().max(180).nullable().optional(),
  reward: promoRewardSchema,
  max_redemptions: z.coerce.number().int().positive().nullable().optional(),
  per_user_limit: z.coerce.number().int().positive().max(100).default(1),
  starts_at: z.string().datetime().nullable().optional(),
  expires_at: z.string().datetime().nullable().optional(),
  is_active: z.boolean().default(true)
});

/** Pages with a place for a banner. The database checks the same list (site_spots.places). */
export const SPOT_PLACES = ["home", "resources", "leaderboard", "stats"] as const;
export type SpotPlace = (typeof SPOT_PLACES)[number];

export const adminSpotSchema = z
  .object({
    id: z.string().uuid().optional(),
    title: z.string().trim().min(1, "Додай заголовок").max(80, "Заголовок задовгий"),
    body: z.string().trim().max(200, "Текст задовгий").default(""),
    cta: z.string().trim().max(30, "Напис на кнопці задовгий").default(""),
    // https only, or a page of the site itself; "//host" and "/\\host" would leave the site.
    url: z.string().trim().max(500).regex(/^(https:\/\/[^\s]+|\/([^/\\\s][^\s]*)?)$/, "Посилання має починатися з https:// або /"),
    image: z.string().max(400_000, "Зображення завелике").regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/, "Некоректне зображення").nullable().optional(),
    places: z.array(z.enum(SPOT_PLACES)).min(1, "Обери хоча б одне місце"),
    is_active: z.boolean(),
    starts_at: z.string().datetime(),
    ends_at: z.string().datetime().nullable()
  })
  .refine((value) => !value.ends_at || Date.parse(value.ends_at) > Date.parse(value.starts_at), "Кінець має бути пізніше за початок");

export const adminSeasonSchema = z.object({
  slug: z.string().trim().min(3).max(64).regex(/^[a-z0-9-]+$/),
  name_ua: z.string().trim().min(2).max(100),
  description_ua: z.string().trim().max(300).optional().default(""),
  kind: z.enum(["macro", "micro"]),
  starts_at: z.string().datetime(),
  ends_at: z.string().datetime(),
  status: z.enum(["draft", "active", "ended", "archived"]).default("active"),
  premium_price_coins: z.coerce.number().int().nonnegative().nullable().optional()
});

export const adminSeasonActionSchema = z.object({
  season_id: z.string().uuid(),
  action: z.enum(["activate", "end", "archive"])
});

export const seasonClaimSchema = z.object({
  tier_id: z.number().int().positive()
});

export const seasonPremiumSchema = z.object({
  season_id: z.string().uuid()
});

export const createDuelSchema = z.object({
  opponent_username: z.string().min(3).max(32).regex(/^[a-zA-Z0-9_]+$/),
  subject_slug: subjectSlugSchema
});

export const respondDuelSchema = z.object({
  action: z.enum(["accept", "decline"])
});

export type Profile = z.infer<typeof profileSchema>;
export type BuyCosmeticInput = z.infer<typeof buyCosmeticSchema>;
export type BuyBadgeInput = z.infer<typeof buyBadgeSchema>;
export type EquipLoadoutInput = z.infer<typeof equipLoadoutSchema>;
export type CosmeticType = z.infer<typeof cosmeticTypeSchema>;
export type PaymentCheckoutInput = z.infer<typeof paymentCheckoutSchema>;
export type RedeemPromoCodeInput = z.infer<typeof redeemPromoCodeSchema>;
export type CreateDuelInput = z.infer<typeof createDuelSchema>;
export type RespondDuelInput = z.infer<typeof respondDuelSchema>;
export type SessionSubmission = z.infer<typeof sessionSubmissionSchema>;
export type LeaderboardQuery = z.infer<typeof leaderboardQuerySchema>;
export type LeaderboardRow = z.infer<typeof leaderboardRowSchema>;
export type EmailAuth = z.infer<typeof emailAuthSchema>;
export type SignUpInput = z.infer<typeof signUpSchema>;
export type ProfileUpdate = z.infer<typeof profileUpdateSchema>;
export type CreateGroupInput = z.infer<typeof createGroupSchema>;
export type JoinGroupInput = z.infer<typeof joinGroupSchema>;
export type GroupJoinRequestRespondInput = z.infer<typeof groupJoinRequestRespondSchema>;
export type AttemptStart = z.infer<typeof attemptStartSchema>;
export type AttemptStartResponse = z.infer<typeof attemptStartResponseSchema>;
export type SessionResult = z.infer<typeof sessionResultSchema>;
export type ExtensionSession = z.infer<typeof extensionSessionSchema>;
export type MeResponse = z.infer<typeof meResponseSchema>;

// ---------------------------------------------------------------------------
// Additive: account settings / consent
// ---------------------------------------------------------------------------
export const TERMS_VERSION = "2026-12-27";
/** Users younger than this need parental consent (Ukrainian practice for data processing). */
export const PARENTAL_CONSENT_AGE = 14;

export const profileSettingsUpdateSchema = profileUpdateSchema.extend({
  show_socials: z.boolean().optional(),
  fair_play_enabled: z.boolean().optional()
});

export const consentSchema = z.object({
  terms_version: z.string().trim().min(1).max(32),
  birth_year: z.number().int().min(1950).max(2025),
  parental_consent: z.boolean().default(false),
  /** One-time choice for accounts that got an automatic username (Google/Discord sign-up). */
  username: usernameSchema.optional()
});

/** Usernames given at sign-up when the user has not chosen one: user_ + 8 hex digits. */
export function isAutoUsername(username: string | null | undefined): boolean {
  return /^user_[0-9a-f]{8}$/.test(username ?? "");
}

/**
 * Whether a user born in `birthYear` may still be under the consent age.
 * With only the year known we assume the youngest possible age (birthday not yet passed).
 */
export function mayBeUnderConsentAge(birthYear: number, now = new Date()) {
  return now.getUTCFullYear() - birthYear - 1 < PARENTAL_CONSENT_AGE;
}

export const accountDeleteSchema = z.object({
  /** Must equal the user's username (typed confirmation). */
  confirm: z.string().min(1).max(64)
});

export type ProfileSettingsUpdate = z.infer<typeof profileSettingsUpdateSchema>;
export type ConsentInput = z.infer<typeof consentSchema>;
