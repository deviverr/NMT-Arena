import type { LeaderboardRow } from "@nmt-arena/shared";
import type { createServerSupabase } from "@/lib/supabase/server";

type Client = ReturnType<typeof createServerSupabase>;

export const leaderboardColumns =
  "id, username, display_name, avatar_url, total_xp, current_rank, current_streak, region, country, tests_completed, is_supporter, has_sanction, global_rank";

/** Leaderboard view row (all columns nullable in generated types). */
export type GlobalViewRow = {
  id: string | null;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  total_xp: number | null;
  current_rank: string | null;
  current_streak: number | null;
  tests_completed: number | null;
  region: string | null;
  global_rank: number | null;
  is_supporter?: boolean | null;
  has_sanction?: boolean | null;
};

export function normalizeLeaderboardRow(row: GlobalViewRow, index: number): LeaderboardRow | null {
  if (!row.id || !row.username) return null;
  return {
    id: row.id,
    username: row.username,
    display_name: row.display_name,
    avatar_url: row.avatar_url,
    total_xp: Number(row.total_xp ?? 0),
    current_rank: row.current_rank ?? "",
    current_streak: Number(row.current_streak ?? 0),
    tests_completed: Number(row.tests_completed ?? 0),
    region: row.region,
    global_rank: Number(row.global_rank ?? index + 1),
    is_supporter: Boolean(row.is_supporter),
    has_sanction: Boolean(row.has_sanction)
  };
}

/** Adds equipped name colours (public loadout + cosmetics). */
export async function withNameColors(supabase: Client, rows: LeaderboardRow[]): Promise<LeaderboardRow[]> {
  const userIds = rows.map((row) => row.id);
  if (userIds.length === 0) return rows;
  const { data: loadouts } = await supabase.from("profile_loadout").select("user_id, name_color_id").in("user_id", userIds);
  const colorIds = Array.from(new Set((loadouts ?? []).map((row) => row.name_color_id).filter((id): id is number => typeof id === "number")));
  const { data: colors } = colorIds.length
    ? await supabase.from("cosmetics").select("id, css_value").in("id", colorIds).eq("type", "name_color")
    : { data: [] };
  const colorById = new Map((colors ?? []).map((row) => [row.id, row.css_value]));
  const byUser = new Map((loadouts ?? []).map((row) => [row.user_id, colorById.get(row.name_color_id ?? -1) ?? null]));
  return rows.map((row) => ({ ...row, name_color_css: byUser.get(row.id) ?? null }));
}
