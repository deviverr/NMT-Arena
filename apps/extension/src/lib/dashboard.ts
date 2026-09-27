/**
 * Response of GET /api/extension/summary (alias of /api/extension/dashboard) on the NMT Arena site.
 * Drives the popup tabs (profile, stats, leaderboard, badges, inventory, challenges) and the
 * гривеньки balance shown in the on-page HUD. Fetched only by the background with a Bearer token.
 */
export type ExtensionDashboard = {
  profile: {
    username: string;
    display_name: string | null;
    avatar_url: string | null;
    total_xp: number;
    current_rank: string;
    current_streak: number;
    longest_streak: number;
    tests_completed: number;
    coin_balance: number;
  } | null;
  recent_sessions: Array<{
    id: string;
    created_at: string;
    source_site: string;
    score: number;
    total_questions: number;
    score_percent: number;
    xp_earned: number;
    time_spent_seconds: number;
    subjects?: { slug: string; name_ua: string; icon: string } | null;
  }>;
  leaderboard: Array<{
    username: string;
    display_name: string | null;
    total_xp: number;
    tests_completed: number;
    current_rank: string;
  }>;
  badges: Array<{
    id?: number;
    slug: string;
    name_ua?: string;
    nameUa?: string;
    description_ua?: string;
    descriptionUa?: string;
    emoji: string;
    is_rare?: boolean;
    earned_at: string | null;
    progress?: { current: number; goal: number; percent: number };
  }>;
  inventory?: {
    count: number;
    recent: Array<{ id: string; event_type: string; title_ua: string; amount_coins: number | null; created_at: string }>;
  };
  daily_challenge: {
    title_ua: string;
    description_ua: string | null;
    min_score_percent: number;
    xp_reward: number;
    bonus_xp_for_first: number | null;
    subjects?: { name_ua: string; icon: string } | null;
  } | null;
  season?: {
    cycle: { name_ua: string; starts_at: string; ends_at: string; days_left: number; percent_elapsed: number } | null;
    event: {
      name_ua: string;
      starts_at: string;
      ends_at: string;
      days_left: number;
      percent_elapsed: number;
      xp_in_season: number;
      milestones: Array<{ xp_required: number; label: string; reached: boolean }>;
    } | null;
  };
};

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const arr = (v: unknown) => (Array.isArray(v) ? v : []);

/** Minimal structural check so a malformed/foreign response can never crash the popup. */
export function normalizeDashboard(raw: unknown): ExtensionDashboard | null {
  if (!isObj(raw)) return null;
  const profile = isObj(raw.profile) && typeof raw.profile.username === "string" ? (raw.profile as ExtensionDashboard["profile"]) : null;
  return {
    profile,
    recent_sessions: arr(raw.recent_sessions).filter(isObj) as ExtensionDashboard["recent_sessions"],
    leaderboard: arr(raw.leaderboard).filter(isObj) as ExtensionDashboard["leaderboard"],
    badges: arr(raw.badges).filter((b) => isObj(b) && typeof b.slug === "string") as ExtensionDashboard["badges"],
    inventory: isObj(raw.inventory)
      ? { count: Number(raw.inventory.count) || 0, recent: arr(raw.inventory.recent).filter(isObj) as NonNullable<ExtensionDashboard["inventory"]>["recent"] }
      : undefined,
    daily_challenge: isObj(raw.daily_challenge) ? (raw.daily_challenge as ExtensionDashboard["daily_challenge"]) : null,
    season: isObj(raw.season)
      ? {
          cycle: isObj(raw.season.cycle) ? (raw.season.cycle as NonNullable<ExtensionDashboard["season"]>["cycle"]) : null,
          event: isObj(raw.season.event)
            ? ({ ...raw.season.event, milestones: arr(raw.season.event.milestones) } as NonNullable<ExtensionDashboard["season"]>["event"])
            : null
        }
      : undefined
  };
}
