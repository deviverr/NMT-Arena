import type { Metadata } from "next";
import Link from "next/link";
import { createServerSupabase } from "@/lib/supabase/server";
import { SeasonTrack } from "@/components/seasons/SeasonTrack";
import type { Database } from "@nmt-arena/supabase";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Сезони",
  description: "Сезони НМТ Арени: скільки триває поточний сезон, які є рівні та нагороди за XP, зароблений у тестах.",
  alternates: { canonical: "/seasons" }
};

export type Season = Database["public"]["Tables"]["seasons"]["Row"];
export type SeasonTier = Database["public"]["Tables"]["season_tiers"]["Row"];
export type SeasonProgress = Database["public"]["Tables"]["user_season_progress"]["Row"];

export default async function SeasonsPage() {
  const supabase = createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();

  const { data: seasons } = await supabase
    .from("seasons")
    .select("*")
    .eq("is_active", true)
    .order("kind", { ascending: false }); // macro first

  const seasonIds = (seasons ?? []).map((s) => s.id);
  const { data: tiers } = seasonIds.length
    ? await supabase.from("season_tiers").select("*").in("season_id", seasonIds).order("tier")
    : { data: [] as SeasonTier[] };

  let progress: SeasonProgress[] = [];
  if (auth.user && seasonIds.length) {
    const { data } = await supabase.from("user_season_progress").select("*").eq("user_id", auth.user.id).in("season_id", seasonIds);
    progress = data ?? [];
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-3xl font-black sm:text-4xl">Сезони</h1>
        <p className="mt-2 text-muted">
          Таймер НМТ-циклу та безкоштовні місячні події. Жодного платного пропуску: тільки прогрес від реальних тестів.
        </p>
      </div>

      {(seasons ?? []).length === 0 && (
        <div className="arena-card">
          <p className="text-muted">Активних сезонів поки немає. Скоро повернемось 👀</p>
        </div>
      )}

      {(seasons ?? []).map((season) => (
        <SeasonTrack
          key={season.id}
          season={season}
          tiers={(tiers ?? []).filter((t) => t.season_id === season.id && t.track === "free")}
          progress={progress.find((p) => p.season_id === season.id) ?? null}
        />
      ))}

      {!auth.user && (
        <Link className="arena-button" href="/login">Увійти, щоб зберігати прогрес подій</Link>
      )}
    </div>
  );
}
