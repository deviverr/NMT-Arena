import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { subjects } from "@nmt-arena/shared";
import { LeaderboardFilters } from "@/components/leaderboard/LeaderboardFilters";
import { LeaderboardTable } from "@/components/leaderboard/LeaderboardTable";
import { createServerSupabase } from "@/lib/supabase/server";
import { normalizeLeaderboardRow, withNameColors } from "@/lib/leaderboard";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ subject: string }> }): Promise<Metadata> {
  const { subject: slug } = await params;
  const subject = subjects.find((item) => item.slug === slug);
  if (!subject) return { title: "Лідерборд", robots: { index: false } };
  return {
    title: `Лідерборд: ${subject.nameUa}`,
    description: `Рейтинг підготовки до НМТ, предмет «${subject.nameUa}»: XP за перевірені тести та кількість пройдених тестів.`,
    alternates: { canonical: `/leaderboard/${subject.slug}` }
  };
}

export default async function SubjectLeaderboardPage({ params }: { params: Promise<{ subject: string }> }) {
  const { subject: subjectSlug } = await params;
  const subject = subjects.find((item) => item.slug === subjectSlug);
  if (!subject) notFound();
  const supabase = createServerSupabase();
  // Subject leaderboard view: excludes banned / shadow-banned users and unreviewed sessions.
  const { data } = await supabase
    .from("leaderboard_by_subject")
    .select("user_id, username, display_name, avatar_url, current_rank, subject_xp, tests_in_subject, is_supporter, subject_rank")
    .eq("subject_slug", subjectSlug)
    .order("subject_xp", { ascending: false })
    .limit(50);
  const base = (data ?? [])
    .map((row, index) =>
      normalizeLeaderboardRow(
        {
          id: row.user_id,
          username: row.username,
          display_name: row.display_name,
          avatar_url: row.avatar_url,
          total_xp: row.subject_xp,
          current_rank: row.current_rank,
          current_streak: 0,
          tests_completed: row.tests_in_subject,
          global_rank: row.subject_rank,
          is_supporter: row.is_supporter
        },
        index
      )
    )
    .filter((row): row is NonNullable<typeof row> => row !== null);
  const { data: sanctions } = base.length
    ? await supabase.from("active_sanctions").select("user_id").in("user_id", base.map((row) => row.id))
    : { data: [] };
  const sanctioned = new Set((sanctions ?? []).map((row) => row.user_id));
  const rows = await withNameColors(supabase, base.map((row) => ({ ...row, has_sanction: sanctioned.has(row.id) })));
  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-3xl font-black sm:text-4xl">{subject.icon} {subject.nameUa}</h1>
        <p className="mt-2 text-muted">XP, зароблений у перевірених тестах з цього предмета.</p>
      </div>
      <LeaderboardFilters selectedSubject={subjectSlug} />
      <LeaderboardTable initialRows={rows} />
    </div>
  );
}
