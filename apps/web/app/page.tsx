import type { Metadata } from "next";
import Link from "next/link";
import { badges, ranks, subjects } from "@nmt-arena/shared";
import { ArrowRight, BadgeCheck, Download, Flame } from "lucide-react";
import { XPBar } from "@/components/shared/XPBar";
import { Reveal } from "@/components/shared/Reveal";
import { LiveHeroStats, LivePlatformStats } from "@/components/stats/LiveHomeStats";
import { createServerSupabase, createServiceSupabase } from "@/lib/supabase/server";
import { PageSpot } from "@/components/spots/PageSpot";
import { Dashboard } from "@/components/home/Dashboard";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { alternates: { canonical: "/" } };

type HomeStats = { players: number; sessions: number; badgesGiven: number };

async function getHomeData(): Promise<{ challenge: { title: string; subject: string | null } | null; stats: HomeStats }> {
  const empty: HomeStats = { players: 0, sessions: 0, badgesGiven: 0 };
  try {
    const supabase = createServiceSupabase();
    const today = new Date().toISOString().slice(0, 10);
    const [{ data: challenge }, players, sessions, badgesGiven] = await Promise.all([
      supabase.from("daily_challenges").select("title_ua, subject:subjects(name_ua)").eq("date", today).maybeSingle(),
      supabase.from("profiles").select("id", { count: "exact", head: true }),
      supabase.from("test_sessions").select("id", { count: "exact", head: true }),
      supabase.from("user_badges").select("id", { count: "exact", head: true })
    ]);
    const challengeRow = challenge as { title_ua: string; subject: { name_ua: string } | null } | null;
    return {
      challenge: challengeRow ? { title: challengeRow.title_ua, subject: challengeRow.subject?.name_ua ?? null } : null,
      stats: { players: players.count ?? 0, sessions: sessions.count ?? 0, badgesGiven: badgesGiven.count ?? 0 }
    };
  } catch {
    return { challenge: null, stats: empty };
  }
}

export default async function HomePage() {
  // Signed-in users get their personal dashboard; guests see the landing page.
  try {
    const supabase = createServerSupabase();
    const { data: auth } = await supabase.auth.getUser();
    if (auth.user) return <Dashboard supabase={supabase} userId={auth.user.id} />;
  } catch {
    /* fall through to the landing page */
  }

  const { challenge, stats } = await getHomeData();
  return (
    <div className="overflow-hidden">
      <section className="relative px-4 pb-14 pt-12 sm:px-6 sm:pt-20 lg:pb-24 lg:pt-28">
        <div className="absolute inset-0 -z-10 bg-[linear-gradient(135deg,#f6faf7_0%,#eef8f1_45%,#fff7df_100%)] dark:bg-[linear-gradient(135deg,#0e1512_0%,#122319_48%,#21190b_100%)]" />
        <div className="absolute inset-x-0 bottom-0 -z-10 h-28 bg-gradient-to-t from-canvas to-transparent" />
        <div className="mx-auto max-w-3xl text-center">
          <span className="arena-chip mb-5 px-3 py-1 text-sm">🎓 Підготовка до НМТ у форматі гри</span>
          <h1 className="text-[2.6rem] font-black leading-[1.02] text-arena-950 dark:text-arena-50 sm:text-6xl md:text-7xl">
            НМТ як арена прогресу
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-lg leading-7 text-muted sm:text-xl sm:leading-8">
            Реальні тести ZNO.Osvita, автоматичний XP, гривеньки, бейджі й сезони в одному легкому ігровому шарі для підготовки.
          </p>
          <div className="mx-auto mt-8 flex max-w-sm flex-col gap-3 sm:max-w-none sm:flex-row sm:justify-center">
            <Link className="arena-button" href="/login?mode=signup">Почати безкоштовно<ArrowRight className="size-5" aria-hidden /></Link>
            <Link className="arena-button-secondary" href="/install"><Download className="size-5" aria-hidden />Встановити розширення</Link>
          </div>
          <LiveHeroStats initial={stats} />
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <LivePlatformStats initial={stats} subjectCount={subjects.length} />
        <div className="mt-3 text-center">
          <Link href="/stats" className="inline-flex min-h-11 items-center text-sm font-bold text-accent hover:underline">Уся статистика →</Link>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16">
        <h2 className="mb-5 text-2xl font-black sm:text-3xl">Як це працює</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {[
            ["1", "Встанови розширення", "Chrome MV3 читає результат тесту та показує живий HUD."],
            ["2", "Проходь тести", "Працюй на знайомому zno.osvita.ua без зміни звичок."],
            ["3", "Заробляй XP", "Стріки, бейджі, щоденні виклики та ранги оновлюються автоматично."]
          ].map(([step, title, body], i) => (
            <Reveal key={step} delay={i * 0.08} className="arena-card flex gap-4 transition hover:-translate-y-1 hover:shadow-soft md:block">
              <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-arena-500 text-xl font-black text-white">{step}</div>
              <div>
                <h3 className="text-xl font-black md:mt-5 md:text-2xl">{title}</h3>
                <p className="mt-1 text-muted md:mt-2">{body}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="bg-inset py-12 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <h2 className="text-2xl font-black sm:text-3xl">Ранги</h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 md:grid-cols-3 sm:gap-4">
            {ranks.map((rank, i) => (
              <Reveal key={rank.name} delay={i * 0.06} className="arena-card transition hover:-translate-y-1 hover:shadow-soft">
                <div className="flex items-center gap-3">
                  <div className="text-4xl">{rank.emoji}</div>
                  <div>
                    <h3 className="text-xl font-black">{rank.name}</h3>
                    <p className="text-sm text-muted">Від {rank.threshold.toLocaleString("uk-UA")} XP</p>
                  </div>
                </div>
                <div className="mt-4"><XPBar totalXp={rank.threshold} /></div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16">
        <div className="flex items-center gap-3">
          <BadgeCheck className="size-8 text-accent" aria-hidden />
          <h2 className="text-2xl font-black sm:text-3xl">Бейджі</h2>
        </div>
        <Reveal className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {badges.map((badge) => (
            <div key={badge.slug} className="rounded-3xl border border-line bg-card p-4 shadow-sm transition hover:-translate-y-1 hover:shadow-soft">
              <div className="text-3xl">{badge.emoji}</div>
              <h3 className="mt-2 font-black leading-tight">{badge.nameUa}</h3>
              <p className="mt-1 text-sm text-muted">{badge.descriptionUa}</p>
            </div>
          ))}
        </Reveal>
      </section>

      <PageSpot place="home" className="mx-auto max-w-7xl px-4 pb-12 sm:px-6" />

      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
        <Link href="/challenges" className="arena-card flex flex-col gap-6 transition hover:shadow-soft md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex items-center gap-2 font-bold text-amber-700 dark:text-amber-300"><Flame aria-hidden /> Щоденний виклик</div>
            <h2 className="mt-2 text-2xl font-black sm:text-3xl">{challenge?.title ?? "Щоденні виклики чекають"}</h2>
            <p className="mt-2 text-muted">
              {challenge
                ? `${challenge.subject ? challenge.subject + " · " : ""}Забери бонус до опівночі і піднімись у рейтингу.`
                : "Відкрий сторінку викликів, щоб побачити сьогоднішнє завдання та квести."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {subjects.slice(0, 4).map((subject) => <span key={subject.slug} className="rounded-full px-3 py-1 text-sm font-bold text-white" style={{ backgroundColor: subject.color }}>{subject.icon} {subject.nameUa}</span>)}
          </div>
        </Link>
      </section>
    </div>
  );
}
