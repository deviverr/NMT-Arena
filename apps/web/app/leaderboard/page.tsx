import type { Metadata } from "next";
import { LeaderboardFilters } from "@/components/leaderboard/LeaderboardFilters";
import { PageSpot } from "@/components/spots/PageSpot";
import { LeaderboardTable } from "@/components/leaderboard/LeaderboardTable";
import { createServerSupabase } from "@/lib/supabase/server";
import { leaderboardColumns, normalizeLeaderboardRow, withNameColors } from "@/lib/leaderboard";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Лідерборд України",
  description: "Загальний рейтинг учнів, які готуються до НМТ: XP за перевірені тести, ранги та стріки. Оновлюється після кожного зарахованого тесту.",
  alternates: { canonical: "/leaderboard" }
};

async function getRows() {
  const supabase = createServerSupabase();
  const { data } = await supabase.from("leaderboard_global").select(leaderboardColumns).order("total_xp", { ascending: false }).limit(50);
  const rows = (data ?? []).map(normalizeLeaderboardRow).filter((row): row is NonNullable<typeof row> => row !== null);
  return withNameColors(supabase, rows);
}

export default async function LeaderboardPage() {
  const rows = await getRows();
  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-3xl font-black sm:text-4xl">Лідерборд України</h1>
        <p className="mt-2 text-muted">XP оновлюється в реальному часі після кожного валідного тесту.</p>
      </div>
      <LeaderboardFilters />
      <LeaderboardTable initialRows={rows} />
      <PageSpot place="leaderboard" />
    </div>
  );
}
