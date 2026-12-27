import type { Metadata } from "next";
import Link from "next/link";
import { badges, subjects, getLevel, levelProgress } from "@nmt-arena/shared";
import { Award, Flame, Target, TrendingUp, Trophy, Users } from "lucide-react";
import { createServerSupabase, createServiceSupabase } from "@/lib/supabase/server";
import { XPBar } from "@/components/shared/XPBar";
import { PageSpot } from "@/components/spots/PageSpot";
import { Reveal } from "@/components/shared/Reveal";

export const metadata: Metadata = {
  title: "Статистика",
  description: "Статистика НМТ Арени: скільки гравців, пройдених тестів і отриманих бейджів, а також твій особистий прогрес.",
  alternates: { canonical: "/stats" }
};

export const dynamic = "force-dynamic";

async function getPlatformStats() {
  try {
    const supabase = createServiceSupabase();
    const [players, sessions, badgesGiven, top] = await Promise.all([
      supabase.from("profiles").select("id", { count: "exact", head: true }),
      supabase.from("test_sessions").select("id", { count: "exact", head: true }),
      supabase.from("user_badges").select("id", { count: "exact", head: true }),
      supabase.from("leaderboard_global").select("display_name, username, total_xp, tests_completed").order("total_xp", { ascending: false }).limit(5)
    ]);
    return {
      players: players.count ?? 0,
      sessions: sessions.count ?? 0,
      badgesGiven: badgesGiven.count ?? 0,
      top: (top.data ?? []).map((r) => ({ name: r.display_name ?? r.username, xp: r.total_xp ?? 0 }))
    };
  } catch {
    return { players: 0, sessions: 0, badgesGiven: 0, top: [] as { name: string; xp: number }[] };
  }
}

type SubjectStat = { slug: string; nameUa: string; icon: string; count: number; avg: number };

async function getMe(supabase: ReturnType<typeof createServerSupabase>, userId: string) {
  const [{ data: profile }, { data: userBadges }, { data: rows }] = await Promise.all([
    supabase.rpc("get_my_profile").maybeSingle(),
    supabase.from("user_badges").select("id", { count: "exact" }).eq("user_id", userId),
    supabase.from("test_sessions").select("score, total_questions, subject_id, subjects(slug, name_ua, icon)").eq("user_id", userId).limit(1000)
  ]);
  // Aggregate per-subject performance in JS.
  const bySubject = new Map<string, SubjectStat>();
  for (const r of rows ?? []) {
    const s = (r as { subjects?: { slug: string; name_ua: string; icon: string } }).subjects;
    if (!s) continue;
    const cur = bySubject.get(s.slug) ?? { slug: s.slug, nameUa: s.name_ua, icon: s.icon, count: 0, avg: 0 };
    const pct = (r as { total_questions: number }).total_questions
      ? ((r as { score: number }).score / (r as { total_questions: number }).total_questions) * 100
      : 0;
    cur.avg = (cur.avg * cur.count + pct) / (cur.count + 1);
    cur.count += 1;
    bySubject.set(s.slug, cur);
  }
  return {
    profile,
    badgeCount: userBadges?.length ?? 0,
    subjectStats: [...bySubject.values()].sort((a, b) => b.count - a.count)
  };
}

export default async function StatsPage() {
  const supabase = createServerSupabase();
  const [{ players, sessions, badgesGiven, top }, { data: auth }] = await Promise.all([
    getPlatformStats(),
    supabase.auth.getUser()
  ]);

  const me = auth.user ? await getMe(supabase, auth.user.id) : null;

  const platformCards = [
    { icon: Users, label: "Гравців", value: players, tone: "text-accent" },
    { icon: Target, label: "Тестів пройдено", value: sessions, tone: "text-violet-600 dark:text-violet-300" },
    { icon: Award, label: "Бейджів отримано", value: badgesGiven, tone: "text-amber-600 dark:text-amber-300" },
    { icon: TrendingUp, label: "Предметів", value: subjects.length, tone: "text-emerald-600 dark:text-emerald-300" }
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6">
      <Reveal>
        <h1 className="text-3xl font-black sm:text-4xl">Статистика 📊</h1>
        <p className="mt-2 text-muted">Пульс Арени в реальному часі та твій особистий прогрес.</p>
      </Reveal>

      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {platformCards.map((card, i) => (
          <Reveal key={card.label} delay={i * 0.06}>
            <div className="arena-card h-full transition hover:-translate-y-1 hover:shadow-soft">
              <card.icon className={`size-7 ${card.tone}`} aria-hidden />
              <div className="mt-3 text-3xl font-black tabular-nums sm:text-4xl">{card.value.toLocaleString("uk-UA")}</div>
              <div className="text-muted">{card.label}</div>
            </div>
          </Reveal>
        ))}
      </section>

      {me?.profile ? (
        <Reveal className="arena-card">
          <h2 className="text-2xl font-black">Твій прогрес</h2>
          <div className="mt-4 flex flex-wrap items-center gap-4">
            <div className="grid size-16 place-items-center rounded-2xl bg-arena-500 text-2xl font-black text-white">
              {getLevel(me.profile.total_xp)}
            </div>
            <div className="min-w-[200px] flex-1">
              <div className="flex items-center justify-between text-sm font-bold">
                <span>Рівень {getLevel(me.profile.total_xp)}</span>
                <span className="text-subtle">{levelProgress(me.profile.total_xp).toNext.toLocaleString("uk-UA")} XP до наступного</span>
              </div>
              <div className="mt-1 h-3 overflow-hidden rounded-full bg-arena-100 dark:bg-arena-900">
                <div className="h-full rounded-full bg-gradient-to-r from-arena-500 to-amber-400 transition-all" style={{ width: `${levelProgress(me.profile.total_xp).percent}%` }} />
              </div>
            </div>
          </div>
          <div className="mt-5"><XPBar totalXp={me.profile.total_xp} /></div>
          <div className="mt-6 grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-5">
            {[
              { label: "XP", value: me.profile.total_xp, icon: TrendingUp },
              { label: "Гривеньки", value: me.profile.coin_balance, icon: Trophy },
              { label: "Тестів", value: me.profile.tests_completed, icon: Target },
              { label: "Стрік", value: me.profile.current_streak, icon: Flame },
              { label: "Бейджів", value: me.badgeCount, icon: Award }
            ].map((s) => (
              <div key={s.label} className="rounded-3xl bg-arena-50 p-4 dark:bg-arena-950">
                <s.icon className="size-5 text-accent" aria-hidden />
                <div className="mt-2 text-2xl font-black tabular-nums">{s.value.toLocaleString("uk-UA")}</div>
                <div className="text-sm text-muted">{s.label}</div>
              </div>
            ))}
          </div>

          {me.subjectStats.length > 0 && (
            <div className="mt-6">
              <h3 className="text-lg font-black">За предметами</h3>
              <div className="mt-3 space-y-2">
                {me.subjectStats.map((s) => (
                  <div key={s.slug} className="flex items-center gap-3">
                    <span className="w-40 shrink-0 truncate font-semibold">{s.icon} {s.nameUa}</span>
                    <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-arena-100 dark:bg-arena-900">
                      <div className="h-full rounded-full bg-arena-500 transition-all" style={{ width: `${Math.round(s.avg)}%` }} />
                    </div>
                    <span className="w-28 shrink-0 text-right text-sm tabular-nums text-subtle">{s.count} тест. · {Math.round(s.avg)}%</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Reveal>
      ) : (
        <Reveal className="arena-card flex flex-col items-start gap-3">
          <h2 className="text-2xl font-black">Твій прогрес</h2>
          <p className="text-muted">Увійди, щоб бачити свій рівень, XP, стріки та статистику за предметами.</p>
          <Link href="/login" className="arena-button">Увійти</Link>
        </Reveal>
      )}

      <section className="grid gap-4 lg:grid-cols-2">
        <Reveal className="arena-card">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-black">Топ гравці</h2>
            <Link href="/leaderboard" className="text-sm font-bold text-accent hover:underline">Весь лідерборд →</Link>
          </div>
          <div className="mt-4 space-y-2">
            {top.length === 0 ? (
              <p className="rounded-3xl bg-arena-50 p-4 text-center text-muted dark:bg-arena-950">Поки що нікого 🚀</p>
            ) : (
              top.map((row, i) => (
                <div key={`${row.name}-${i}`} className="flex items-center gap-3 rounded-3xl bg-arena-50 p-3 dark:bg-arena-950">
                  <div className="grid size-9 place-items-center rounded-full bg-card font-black text-arena-700 dark:text-arena-100">{i + 1}</div>
                  <div className="min-w-0 flex-1 truncate font-extrabold">{row.name}</div>
                  <div className="font-black tabular-nums text-accent">{row.xp.toLocaleString("uk-UA")} XP</div>
                </div>
              ))
            )}
          </div>
        </Reveal>

        <Reveal className="arena-card" delay={0.08}>
          <h2 className="text-2xl font-black">Бейджі для колекції</h2>
          <p className="mt-1 text-sm text-muted">{badges.length} бейджів чекають на тебе.</p>
          <div className="mt-4 flex flex-wrap gap-2 text-3xl">
            {badges.slice(0, 12).map((b) => <span key={b.slug} title={b.nameUa}>{b.emoji}</span>)}
          </div>
          <Link href="/badges" className="arena-button-secondary mt-5">Усі бейджі</Link>
        </Reveal>
      </section>

      <PageSpot place="stats" />
    </div>
  );
}
