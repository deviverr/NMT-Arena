import Link from "next/link";
import { ArrowRight, BookOpen, CalendarCheck, Download, Flame, Snowflake, Sparkles, Swords, Target, Trophy, Users } from "lucide-react";
import { getLevel, levelProgress, rankProgress } from "@nmt-arena/shared";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@nmt-arena/supabase";
import { kyivDateString } from "@/lib/kyiv";

type Supa = SupabaseClient<Database>;

function mondayOf(dateString: string) {
  const d = new Date(`${dateString}T00:00:00Z`);
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day);
  return d.toISOString().slice(0, 10);
}

function daysLeft(endsAt: string) {
  return Math.max(0, Math.ceil((new Date(endsAt).getTime() - Date.now()) / 86_400_000));
}

function Bar({ percent, className = "from-arena-500 to-amber-400" }: { percent: number; className?: string }) {
  return (
    <div className="h-2.5 overflow-hidden rounded-full bg-accent-soft" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
      <div className={`h-full rounded-full bg-gradient-to-r ${className}`} style={{ width: `${Math.max(3, percent)}%` }} />
    </div>
  );
}

function CardTitle({ icon: Icon, children, tone = "text-accent" }: { icon: typeof Flame; children: React.ReactNode; tone?: string }) {
  return (
    <h2 className="flex items-center gap-2 text-sm font-black uppercase tracking-wide text-subtle">
      <Icon className={`size-4 ${tone}`} aria-hidden />
      {children}
    </h2>
  );
}

export async function Dashboard({ supabase, userId }: { supabase: Supa; userId: string }) {
  const today = kyivDateString();
  const utcToday = new Date().toISOString().slice(0, 10);
  const weekStart = mondayOf(today);

  const [{ data: profile }, { data: challenge }, { data: completion }, { data: quests }, { data: questProgress }, { data: seasons }, { data: seasonProgress }] =
    await Promise.all([
      supabase.rpc("get_my_profile").maybeSingle(),
      supabase
        .from("daily_challenges")
        .select("title_ua, description_ua, min_score_percent, xp_reward, subjects(name_ua, icon)")
        .in("date", [today, utcToday])
        .order("date", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("daily_challenge_completions")
        .select("id, daily_challenges!inner(date)")
        .eq("user_id", userId)
        .in("daily_challenges.date", [today, utcToday])
        .limit(1)
        .maybeSingle(),
      supabase.from("quests").select("id, slug, title_ua, emoji, quest_type, xp_reward").eq("is_active", true).order("quest_type"),
      supabase.from("user_quest_progress").select("quest_id, progress, goal, is_completed").eq("user_id", userId).in("period_start", [today, utcToday, weekStart]),
      supabase.from("seasons").select("id, name_ua, kind, ends_at").eq("is_active", true).order("kind", { ascending: false }),
      supabase.from("user_season_progress").select("season_id, xp_in_season").eq("user_id", userId)
    ]);

  const name = profile?.display_name || profile?.username || "гравцю";
  const totalXp = profile?.total_xp ?? 0;
  const level = getLevel(totalXp);
  const lvl = levelProgress(totalXp);
  const rank = rankProgress(totalXp);
  const streak = profile?.current_streak ?? 0;
  const activeToday = profile?.last_active_date === today;
  const needsExtension = (profile?.tests_completed ?? 0) === 0;

  const progressById = new Map((questProgress ?? []).map((row) => [row.quest_id, row]));
  const questCards = (quests ?? [])
    .map((q) => {
      const p = progressById.get(q.id);
      const goal = p?.goal ?? 1;
      const current = Math.min(p?.progress ?? 0, goal);
      return { ...q, goal, current, done: Boolean(p?.is_completed), percent: Math.round((current / goal) * 100) };
    })
    .sort((a, b) => Number(a.done) - Number(b.done))
    .slice(0, 3);

  const season = (seasons ?? []).find((s) => s.kind === "micro") ?? (seasons ?? [])[0] ?? null;
  const seasonXp = season ? Number((seasonProgress ?? []).find((r) => r.season_id === season.id)?.xp_in_season ?? 0) : 0;
  const { data: tiers } = season
    ? await supabase.from("season_tiers").select("tier, xp_required").eq("season_id", season.id).eq("track", "free").order("xp_required")
    : { data: null };
  const nextTier = (tiers ?? []).find((t) => t.xp_required > seasonXp) ?? null;
  const prevTierXp = [...(tiers ?? [])].reverse().find((t) => t.xp_required <= seasonXp)?.xp_required ?? 0;
  const tierPercent = nextTier ? Math.round(((seasonXp - prevTierXp) / Math.max(1, nextTier.xp_required - prevTierXp)) * 100) : 100;
  const subject = (challenge as unknown as { subjects: { name_ua: string; icon: string } | null } | null)?.subjects ?? null;

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4 py-6 sm:space-y-5 sm:px-6 sm:py-8">
      {/* Greeting + level */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-arena-500 to-arena-700 p-5 text-white shadow-soft sm:p-7">
        <div className="pointer-events-none absolute -right-10 -top-16 size-56 rounded-full bg-white/10 blur-2xl" aria-hidden />
        <div className="pointer-events-none absolute -bottom-20 right-24 size-40 rounded-full bg-amber-300/20 blur-2xl" aria-hidden />
        <div className="relative flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-bold text-white/80">Привіт, {name}!</p>
            <h1 className="mt-1 text-3xl font-black leading-tight sm:text-4xl">
              {activeToday ? "Сьогодні ти вже в грі 💪" : "Готовий до нового тесту?"}
            </h1>
            <p className="mt-2 text-sm font-semibold text-white/85">
              {rank.current.emoji} {rank.current.name}
              {rank.next ? ` · ще ${rank.remaining.toLocaleString("uk-UA")} XP до «${rank.next.name}»` : " · максимальний ранг"}
            </p>
          </div>
          <div className="w-full rounded-2xl bg-white/15 p-4 backdrop-blur md:w-80">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-bold text-white/85">Рівень</span>
              <span className="text-3xl font-black tabular-nums">{level}</span>
            </div>
            <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-white/20">
              <div className="h-full rounded-full bg-amber-300" style={{ width: `${Math.max(3, lvl.percent)}%` }} />
            </div>
            <p className="mt-1.5 text-xs font-bold text-white/80 tabular-nums">
              {totalXp.toLocaleString("uk-UA")} XP · ще {lvl.toNext.toLocaleString("uk-UA")} до рівня {level + 1}
            </p>
          </div>
        </div>
      </section>

      {needsExtension && (
        <section className="arena-card flex flex-col gap-4 border-amber-300 bg-gradient-to-br from-amber-50 to-card dark:border-amber-400/30 dark:from-amber-400/10 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-200">
              <Download className="size-6" aria-hidden />
            </span>
            <div>
              <h2 className="text-lg font-black">Підключи розширення</h2>
              <p className="text-sm text-muted">Без нього тести на zno.osvita.ua не приносять XP. Встановлення — хвилина.</p>
            </div>
          </div>
          <Link href="/install" className="arena-button shrink-0">
            Встановити <ArrowRight className="size-5" aria-hidden />
          </Link>
        </section>
      )}

      <div className="grid gap-4 sm:gap-5 md:grid-cols-2 lg:grid-cols-3">
        {/* Streak */}
        <section className="arena-card flex flex-col">
          <CardTitle icon={Flame} tone="text-orange-500">Стрік</CardTitle>
          <div className="mt-3 flex items-center gap-4">
            <span className={`grid size-16 shrink-0 place-items-center rounded-2xl text-3xl ${activeToday ? "bg-orange-100 dark:bg-orange-400/15" : "bg-inset grayscale"}`} aria-hidden>
              🔥
            </span>
            <div>
              <p className="text-4xl font-black tabular-nums leading-none">{streak}</p>
              <p className="mt-1 text-sm font-bold text-subtle">{streak === 1 ? "день поспіль" : "днів поспіль"}</p>
            </div>
          </div>
          <p className="mt-4 text-sm text-muted">
            {activeToday ? "Стрік на сьогодні збережено. Повертайся завтра!" : "Пройди будь-який тест до півночі, щоб не втратити стрік."}
          </p>
          <p className="mt-auto flex items-center gap-1.5 pt-3 text-xs font-bold text-sky-700 dark:text-sky-300">
            <Snowflake className="size-3.5" aria-hidden />
            Заморозок: {profile?.streak_freezes ?? 0}
          </p>
        </section>

        {/* Daily challenge */}
        <Link href="/challenges" className="arena-card group flex flex-col transition hover:-translate-y-0.5 hover:shadow-soft">
          <CardTitle icon={CalendarCheck} tone="text-amber-500">Виклик дня</CardTitle>
          {challenge ? (
            <>
              <p className="mt-3 text-sm font-bold text-amber-700 dark:text-amber-300">{subject ? `${subject.icon} ${subject.name_ua}` : "Будь-який предмет"}</p>
              <h3 className="mt-1 text-xl font-black leading-tight">{challenge.title_ua}</h3>
              <p className="mt-2 line-clamp-2 text-sm text-muted">{challenge.description_ua}</p>
              <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4">
                <span className="arena-chip">{Number(challenge.min_score_percent)}%+ · +{challenge.xp_reward} XP</span>
                {completion ? (
                  <span className="text-sm font-black text-accent">✅ Виконано</span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-sm font-black text-accent">
                    Прийняти <ArrowRight className="size-4 transition group-hover:translate-x-0.5" aria-hidden />
                  </span>
                )}
              </div>
            </>
          ) : (
            <p className="mt-3 text-muted">Сьогоднішній виклик ще готується. Зазирни до квестів!</p>
          )}
        </Link>

        {/* Quests */}
        <section className="arena-card flex flex-col md:col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between gap-2">
            <CardTitle icon={Target}>Квести</CardTitle>
            <Link href="/challenges" className="-my-2 inline-flex min-h-11 items-center text-sm font-bold text-accent hover:underline">
              Усі
            </Link>
          </div>
          {questCards.length === 0 ? (
            <p className="mt-3 text-sm text-muted">Активних квестів немає.</p>
          ) : (
            <ul className="mt-3 space-y-3">
              {questCards.map((q) => (
                <li key={q.slug} className="flex items-center gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-inset text-xl" aria-hidden>{q.emoji}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className={`truncate text-sm font-black ${q.done ? "text-subtle line-through" : ""}`}>{q.title_ua}</p>
                      <span className="shrink-0 text-xs font-bold text-subtle tabular-nums">{q.current}/{q.goal}</span>
                    </div>
                    <div className="mt-1.5">
                      <Bar percent={q.percent} className={q.done ? "from-arena-400 to-arena-500" : "from-arena-500 to-amber-400"} />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Season */}
        <Link href="/seasons" className="arena-card group flex flex-col transition hover:-translate-y-0.5 hover:shadow-soft md:col-span-2">
          <CardTitle icon={Sparkles} tone="text-violet-500">Сезон</CardTitle>
          {season ? (
            <>
              <div className="mt-3 flex flex-wrap items-end justify-between gap-2">
                <h3 className="text-xl font-black">{season.name_ua}</h3>
                <span className="text-sm font-bold text-subtle">ще {daysLeft(season.ends_at)} дн.</span>
              </div>
              <div className="mt-3">
                <Bar percent={tierPercent} className="from-violet-500 to-fuchsia-400" />
              </div>
              <p className="mt-2 text-sm text-muted tabular-nums">
                {seasonXp.toLocaleString("uk-UA")} XP у сезоні
                {nextTier ? ` · до рівня ${nextTier.tier}: ${(nextTier.xp_required - seasonXp).toLocaleString("uk-UA")} XP` : " · усі нагороди відкрито 🎉"}
              </p>
            </>
          ) : (
            <p className="mt-3 text-muted">Новий сезон скоро стартує.</p>
          )}
        </Link>

        {/* Quick links */}
        <section className="arena-card">
          <CardTitle icon={Trophy}>Швидкий доступ</CardTitle>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {[
              { href: "/duels", label: "Дуелі", icon: Swords, tone: "text-rose-500" },
              { href: "/groups", label: "Групи", icon: Users, tone: "text-sky-500" },
              { href: "/resources", label: "Ресурси", icon: BookOpen, tone: "text-accent" }
            ].map(({ href, label, icon: Icon, tone }) => (
              <Link
                key={href}
                href={href}
                className="flex min-h-[5rem] flex-col items-center justify-center gap-2 rounded-2xl bg-inset text-sm font-bold transition hover:bg-accent-soft active:scale-[0.97]"
              >
                <Icon className={`size-6 ${tone}`} aria-hidden />
                {label}
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
