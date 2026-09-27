import { badges } from "./constants";

type BadgeProgressStats = {
  current_rank?: string | null;
  current_streak?: number | null;
  longest_streak?: number | null;
  tests_completed?: number | null;
  inventory_count?: number;
  duel_wins?: number;
  season_tier?: number;
  coin_only_cosmetics_owned?: number;
  coin_only_cosmetics_total?: number;
};

export type BadgeProgress = {
  slug: string;
  current: number;
  goal: number;
  percent: number;
};

function progress(slug: string, current: number, goal: number): BadgeProgress {
  const safeGoal = Math.max(1, goal);
  const safeCurrent = Math.min(Math.max(0, current), safeGoal);
  return { slug, current: safeCurrent, goal: safeGoal, percent: Math.min(100, Math.round((safeCurrent / safeGoal) * 100)) };
}

export function getBadgeProgress(slug: string, stats: BadgeProgressStats): BadgeProgress {
  const badge = badges.find((item) => item.slug === slug);
  const value = badge?.triggerValue as Record<string, unknown> | undefined;

  switch (badge?.triggerType) {
    case "tests_count":
      return progress(slug, stats.tests_completed ?? 0, Number(value?.count ?? 1));
    case "streak":
      return progress(slug, Math.max(stats.current_streak ?? 0, stats.longest_streak ?? 0), Number(value?.days ?? 1));
    case "rank":
      return progress(slug, stats.current_rank === value?.rank ? 1 : 0, 1);
    case "inventory_count":
      return progress(slug, stats.inventory_count ?? 0, Number(value?.count ?? 1));
    case "duel_wins":
      return progress(slug, stats.duel_wins ?? 0, Number(value?.count ?? 1));
    case "season_milestone":
      return progress(slug, stats.season_tier ?? 0, Number(value?.tier ?? 1));
    case "shop_collection":
      return progress(slug, stats.coin_only_cosmetics_owned ?? 0, stats.coin_only_cosmetics_total ?? 1);
    default:
      return progress(slug, 0, 1);
  }
}
