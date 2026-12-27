import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { badges, subjects, rankLabel, getBadgeProgress } from "@nmt-arena/shared";
import { createServerSupabase, createServiceSupabase } from "@/lib/supabase/server";
import { SanctionBadge, SupporterBadge } from "@/components/ui/UserMarks";
import { formatDate, formatTimeLeft } from "@/components/ui/format";
import { XPBar } from "@/components/shared/XPBar";
import { RankBadge } from "@/components/shared/RankBadge";
import { FriendshipButton } from "@/components/friends/FriendActions";
import { friendRelation } from "@/lib/friends/relation";
import { WelcomeToast } from "@/components/ui/WelcomeToast";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }): Promise<Metadata> {
  const { username } = await params;
  const supabase = createServerSupabase();
  const { data: profile } = await supabase
    .from("profiles")
    .select("username, display_name, total_xp, tests_completed")
    .eq("username", username)
    .single();
  // Many pupils are minors: the page opens by its link, but search engines are asked not to list it.
  const robots = { index: false, follow: true };
  if (!profile) return { title: "Профіль", robots };
  const name = profile.display_name ?? profile.username;
  const description = `${name} (@${profile.username}) на НМТ Арені: ${rankLabel(profile.total_xp)}, ${profile.total_xp.toLocaleString("uk-UA")} XP, ${profile.tests_completed} тестів.`;
  return {
    title: `${name} (@${profile.username})`,
    description,
    robots,
    alternates: { canonical: `/profile/${profile.username}` },
    openGraph: {
      title: `${name} - НМТ Арена`,
      description,
      images: [`/api/og/${profile.username}`]
    }
  };
}

export default async function PublicProfilePage({
  params,
  searchParams
}: {
  params: Promise<{ username: string }>;
  searchParams: Promise<{ welcome?: string }>;
}) {
  const { username } = await params;
  const query = await searchParams;
  const supabase = createServerSupabase();
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, username, display_name, avatar_url, bio, total_xp, current_rank, current_streak, longest_streak, tests_completed, supporter_until")
    .eq("username", username)
    .maybeSingle();
  if (!profile) notFound();
  const { data: auth } = await supabase.auth.getUser();
  const isOwnProfile = auth.user?.id === profile.id;
  // Only for the owner and members of the same group; everybody else gets no row.
  const { data: place } = auth.user
    ? await supabase.from("profile_places").select("school, city").eq("id", profile.id).maybeSingle()
    : { data: null };
  const { data: pairRows } = auth.user && !isOwnProfile
    ? await supabase
        .from("friends")
        .select("id, requester_id, addressee_id, status")
        .or(`and(requester_id.eq.${auth.user.id},addressee_id.eq.${profile.id}),and(requester_id.eq.${profile.id},addressee_id.eq.${auth.user.id})`)
    : { data: null };
  const relation = auth.user && !isOwnProfile ? friendRelation(pairRows ?? [], auth.user.id, profile.id) : null;
  const { data: sessions } = await supabase.from("test_sessions").select("id, created_at, source_site, score, total_questions, xp_earned, time_spent_seconds, subjects(name_ua, icon)").eq("user_id", profile.id).order("created_at", { ascending: false }).limit(8);
  const { data: userBadges } = await supabase.from("user_badges").select("badge_id, badge_definitions(slug)").eq("user_id", profile.id);
  const { data: loadout } = await supabase.from("profile_loadout").select("name_color_id, avatar_frame_id, flair_id").eq("user_id", profile.id).maybeSingle();
  // Counts for badge progress are private tables (own-row RLS): count server-side.
  const service = createServiceSupabase();
  const [{ count: inventoryCount }, { count: duelWins }, { data: coinOnly }, { data: ownedCoinOnly }, { data: sanctions }] = await Promise.all([
    service.from("inventory_events").select("id", { count: "exact", head: true }).eq("user_id", profile.id),
    service.from("duels").select("id", { count: "exact", head: true }).eq("winner_id", profile.id),
    supabase.from("cosmetics").select("id").not("coin_price", "is", null).is("money_price_uah", null).eq("is_active", true),
    supabase.from("user_cosmetics").select("cosmetic_id").eq("user_id", profile.id),
    supabase.from("active_sanctions").select("kind, expires_at").eq("user_id", profile.id).order("expires_at", { ascending: false, nullsFirst: true }).limit(1)
  ]);
  const sanction = sanctions?.[0] ?? null;
  const supporter = !!profile.supporter_until && Date.parse(profile.supporter_until) > Date.now();
  const earned = new Set((userBadges ?? []).map((item) => item.badge_definitions?.slug).filter(Boolean));
  const ownedSet = new Set((ownedCoinOnly ?? []).map((row) => row.cosmetic_id));
  const loadoutIds = [loadout?.name_color_id, loadout?.avatar_frame_id, loadout?.flair_id].filter((id): id is number => typeof id === "number");
  const { data: worn } = loadoutIds.length
    ? await supabase.from("cosmetics").select("id, type, css_value").in("id", loadoutIds)
    : { data: [] as { id: number; type: string; css_value: string | null }[] };
  const wornCss = (type: string, id: number | null | undefined) => (worn ?? []).find((c) => c.id === id && c.type === type)?.css_value ?? null;
  const nameColorCss = wornCss("name_color", loadout?.name_color_id);
  const frameCss = wornCss("avatar_frame", loadout?.avatar_frame_id);
  const flairCss = wornCss("flair", loadout?.flair_id);
  const nameStyle = nameColorCss ? { color: nameColorCss } : undefined;
  const badgeStats = {
    ...profile,
    inventory_count: inventoryCount ?? 0,
    duel_wins: duelWins ?? 0,
    coin_only_cosmetics_total: coinOnly?.length ?? 0,
    coin_only_cosmetics_owned: (coinOnly ?? []).filter((item) => ownedSet.has(item.id)).length
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <WelcomeToast show={isOwnProfile && query.welcome === "1"} />
      {isOwnProfile && sanction && (
        <section className="arena-card border-2 border-red-300 bg-red-50/60 dark:border-red-900 dark:bg-red-950/30" role="alert">
          <h2 className="text-xl font-black text-red-700 dark:text-red-200">Діє обмеження чесної гри</h2>
          <p className="mt-2 text-sm text-muted">
            Під час одного з тестів система чесної гри виявила ознаки використання ШІ або сторонньої допомоги. Позначку 🤖 бачать інші
            учасники та вчителі твоїх груп; поки вона діє, чисті сесії дають половину XP і не дають гривеньок. Вона зникне{" "}
            {formatTimeLeft(sanction.expires_at)}{sanction.expires_at ? ` (${formatDate(sanction.expires_at, true)})` : ""}. Якщо вважаєш це
            помилкою — напиши на <a className="font-bold underline" href="mailto:support@nmt-arena.fun">support@nmt-arena.fun</a>.
          </p>
        </section>
      )}
      <section className="arena-card">
        <div className="flex flex-col items-center gap-5 text-center sm:flex-row sm:items-center sm:text-left">
          <div className="grid size-28 shrink-0 place-items-center rounded-full" style={frameCss ? { background: frameCss, padding: 6 } : undefined}>
            <div className="grid size-full place-items-center overflow-hidden rounded-full bg-arena-100 text-4xl font-black text-arena-700 ring-2 ring-card dark:bg-arena-900 dark:text-arena-100">
              {profile.avatar_url ? <img src={profile.avatar_url} alt="" className="size-full object-cover" /> : profile.username.slice(0, 2).toUpperCase()}
            </div>
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="break-words text-3xl font-black sm:text-4xl" style={nameStyle}>
              {profile.display_name ?? profile.username}
              {flairCss && <span className="ml-2 align-middle text-3xl" aria-hidden>{flairCss}</span>}
            </h1>
            <p className="text-muted">@{profile.username}</p>
            {profile.bio ? <p className="mt-3 max-w-2xl">{profile.bio}</p> : null}
            <div className="mt-4 flex flex-wrap justify-center gap-2 sm:justify-start">
              <RankBadge totalXp={profile.total_xp} />
              {supporter && <SupporterBadge />}
              {sanction && <SanctionBadge expiresAt={sanction.expires_at} kind={sanction.kind} />}
              {place?.school ? <span className="rounded-full bg-arena-50 px-3 py-1 text-sm font-bold dark:bg-arena-950">{place.school}</span> : null}
              {place?.city ? <span className="rounded-full bg-arena-50 px-3 py-1 text-sm font-bold dark:bg-arena-950">{place.city}</span> : null}
            </div>
          </div>
          {relation && <FriendshipButton username={profile.username} relation={relation} />}
          {isOwnProfile && (
            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-col lg:flex-row">
              <Link href="/profile/edit" className="arena-button-secondary px-4">Редагувати</Link>
              <Link href="/settings" className="arena-button-secondary px-4">Налаштування</Link>
            </div>
          )}
        </div>
        <div className="mt-6"><XPBar totalXp={profile.total_xp} /></div>
      </section>

      <section className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
        {[["Усього XP", profile.total_xp], ["Тестів", profile.tests_completed], ["Кращий стрік", profile.longest_streak], ["Поточний стрік", profile.current_streak]].map(([label, value]) => (
          <div key={label} className="rounded-3xl border border-line bg-card p-4 sm:p-5"><div className="text-2xl font-black tabular-nums sm:text-3xl">{Number(value).toLocaleString("uk-UA")}</div><div className="text-sm text-muted">{label}</div></div>
        ))}
      </section>

      <section className="arena-card">
        <h2 className="text-xl font-black sm:text-2xl">Предмети</h2>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 md:grid-cols-4">
          {subjects.map((subject) => <div key={subject.slug} className="flex items-center gap-2 rounded-2xl bg-inset p-3"><span className="text-2xl" aria-hidden>{subject.icon}</span><span className="min-w-0 text-sm font-black leading-tight">{subject.nameUa}</span></div>)}
        </div>
      </section>

      <section className="arena-card">
        <h2 className="text-xl font-black sm:text-2xl">Бейджі</h2>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5">
          {badges.map((badge) => {
            const isEarned = earned.has(badge.slug);
            const progress = getBadgeProgress(badge.slug, badgeStats);
            return (
              <div key={badge.slug} className={isEarned ? "rounded-2xl bg-accent-soft p-3 sm:p-4" : "rounded-2xl bg-inset p-3 opacity-70 grayscale sm:p-4"} title={badge.descriptionUa}>
                <div className="text-3xl">{badge.emoji}</div>
                <div className="font-black">{badge.nameUa}</div>
                {!isEarned && (
                  <div className="mt-2">
                    <div className="h-1.5 overflow-hidden rounded-full bg-card"><div className="h-full bg-arena-500" style={{ width: `${progress.percent}%` }} /></div>
                    <p className="mt-1 text-xs font-bold text-subtle">{progress.current}/{progress.goal}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="arena-card">
        <h2 className="text-xl font-black sm:text-2xl">Останні сесії</h2>
        {(sessions ?? []).length === 0 && <p className="mt-3 text-muted">Ще немає пройдених тестів.</p>}
        <ul className="mt-4 space-y-2 sm:hidden">
          {(sessions ?? []).map((session) => (
            <li key={session.id} className="flex items-center gap-3 rounded-2xl bg-inset p-3">
              <span className="text-2xl" aria-hidden>{session.subjects?.icon ?? "📝"}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-black">{session.subjects?.name_ua ?? "НМТ"}</span>
                <span className="block text-xs text-subtle">{session.created_at ? new Date(session.created_at).toLocaleDateString("uk-UA") : "—"} · {Math.round(session.time_spent_seconds / 60)} хв</span>
              </span>
              <span className="text-right">
                <span className="block font-black tabular-nums">{session.score}/{session.total_questions}</span>
                <span className="block text-xs font-bold text-accent">+{session.xp_earned} XP</span>
              </span>
            </li>
          ))}
        </ul>
        <div className={`mt-4 hidden overflow-x-auto ${(sessions ?? []).length ? "sm:block" : ""}`}>
          <table className="w-full min-w-[560px] text-left">
            <thead><tr className="text-sm text-subtle"><th className="py-2">Дата</th><th>Предмет</th><th>Сайт</th><th>Результат</th><th>XP</th><th>Час</th></tr></thead>
            <tbody>{(sessions ?? []).map((session) => <tr key={session.id} className="border-t border-line"><td className="py-3">{session.created_at ? new Date(session.created_at).toLocaleDateString("uk-UA") : "—"}</td><td>{session.subjects?.icon} {session.subjects?.name_ua ?? "НМТ"}</td><td>{session.source_site}</td><td>{session.score}/{session.total_questions}</td><td>{session.xp_earned}</td><td>{Math.round(session.time_spent_seconds / 60)} хв</td></tr>)}</tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
