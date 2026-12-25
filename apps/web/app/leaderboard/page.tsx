import { LeaderboardFilters } from "@/components/leaderboard/LeaderboardFilters";
import { LeaderboardTable } from "@/components/leaderboard/LeaderboardTable";
import { createServerSupabase } from "@/lib/supabase/server";
import { normalizeLeaderboardRow, withNameColors } from "@/lib/leaderboard";

export const dynamic = "force-dynamic";

async function getBoard() {
  const supabase = createServerSupabase();
  const [{ data }, { data: auth }] = await Promise.all([
    supabase.from("leaderboard_global").select("*").order("total_xp", { ascending: false }).limit(50),
    supabase.auth.getUser()
  ]);
  const rows = (data ?? []).map(normalizeLeaderboardRow).filter((row): row is NonNullable<typeof row> => row !== null);
  // The view leaves school, city and region empty for guests.
  return { rows: await withNameColors(supabase, rows), signedIn: Boolean(auth.user) };
}

export default async function LeaderboardPage() {
  const { rows, signedIn } = await getBoard();
  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-3xl font-black sm:text-4xl">Лідерборд України</h1>
        <p className="mt-2 text-muted">XP оновлюється в реальному часі після кожного валідного тесту.</p>
      </div>
      <LeaderboardFilters />
      <LeaderboardTable initialRows={rows} showSchool={signedIn} />
    </div>
  );
}
