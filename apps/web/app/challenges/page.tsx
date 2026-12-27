import type { Metadata } from "next";
import { createServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Виклики та квести",
  description: "Щоденний виклик і тижневі квести для підготовки до НМТ: проходь тести з потрібного предмета й отримуй бонусний XP.",
  alternates: { canonical: "/challenges" }
};

function mondayOf(date: Date) {
  const d = new Date(date);
  const day = (d.getUTCDay() + 6) % 7; // 0 = Monday
  d.setUTCDate(d.getUTCDate() - day);
  return d.toISOString().slice(0, 10);
}

type QuestRow = { id: number; slug: string; title_ua: string; description_ua: string; emoji: string; quest_type: string; xp_reward: number };
type ProgressRow = { quest_id: number; progress: number | null; goal: number; is_completed: boolean | null; period_start: string };

export default async function ChallengesPage() {
  const supabase = createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  const today = new Date().toISOString().slice(0, 10);
  const weekStart = mondayOf(new Date());

  const { data: challenge } = await supabase
    .from("daily_challenges")
    .select("title_ua, description_ua, min_score_percent, xp_reward, bonus_xp_for_first, subjects(name_ua, icon)")
    .eq("date", today)
    .maybeSingle();

  const { data: questRows } = await supabase
    .from("quests")
    .select("id, slug, title_ua, description_ua, emoji, quest_type, xp_reward")
    .eq("is_active", true)
    .order("quest_type", { ascending: true });
  const quests = (questRows ?? []) as QuestRow[];

  let progressByQuest = new Map<number, ProgressRow>();
  let challengeDone = false;
  if (auth.user) {
    const { data: progress } = await supabase
      .from("user_quest_progress")
      .select("quest_id, progress, goal, is_completed, period_start")
      .eq("user_id", auth.user.id)
      .in("period_start", [today, weekStart]);
    progressByQuest = new Map((progress ?? []).map((p) => [p.quest_id, p as ProgressRow]));

    const { data: completion } = await supabase
      .from("daily_challenge_completions")
      .select("id, daily_challenges!inner(date)")
      .eq("user_id", auth.user.id)
      .eq("daily_challenges.date", today)
      .maybeSingle();
    challengeDone = Boolean(completion);
  }

  const subject = (challenge as unknown as { subjects: { name_ua: string; icon: string } | null } | null)?.subjects;

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-3xl font-black sm:text-4xl">Виклики та квести</h1>
        <p className="mt-2 text-muted">Щоденні завдання тримають темп, тижневі квести дають великий бонус.</p>
      </div>

      {challenge && (
        <section className="arena-card">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="font-extrabold text-amber-600 dark:text-amber-300">{new Date().toLocaleDateString("uk-UA")}{subject ? ` · ${subject.icon} ${subject.name_ua}` : ""}</p>
              <h2 className="mt-2 text-3xl font-black">{challenge.title_ua}</h2>
              <p className="mt-2 text-muted">{challenge.description_ua}</p>
              <p className="mt-2 text-sm font-bold text-accent">Вимога: {Number(challenge.min_score_percent)}%+ · Нагорода: {challenge.xp_reward} XP{challenge.bonus_xp_for_first ? `, перший +${challenge.bonus_xp_for_first} XP` : ""}</p>
            </div>
            <div className={`rounded-3xl px-5 py-4 text-center font-black ${challengeDone ? "bg-arena-100 text-arena-800 dark:bg-arena-900 dark:text-arena-100" : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-100"}`}>
              {challengeDone ? "✅ Виконано" : "Скидання о 00:00"}
            </div>
          </div>
        </section>
      )}

      <section className="grid gap-4 md:grid-cols-2">
        {quests.map((quest) => {
          const prog = progressByQuest.get(quest.id);
          const goal = prog?.goal ?? 1;
          const current = Math.min(prog?.progress ?? 0, goal);
          const percent = Math.round((current / goal) * 100);
          const done = prog?.is_completed ?? false;
          return (
            <div key={quest.slug} className="arena-card">
              <div className="flex items-start gap-3">
                <div className="text-4xl">{quest.emoji}</div>
                <div className="flex-1">
                  <div className="text-sm font-extrabold uppercase tracking-wide text-accent">{quest.quest_type === "daily" ? "Щоденний" : "Тижневий"}</div>
                  <h2 className="text-xl font-black">{quest.title_ua}{done && <span className="ml-2 text-accent">✅</span>}</h2>
                  <p className="mt-1 text-muted">{quest.description_ua}</p>
                  <div className="mt-4 h-3 overflow-hidden rounded-full bg-arena-100 dark:bg-arena-900">
                    <div className="h-full rounded-full bg-arena-500 transition-all" style={{ width: `${percent}%` }} />
                  </div>
                  <p className="mt-1 text-sm font-semibold text-subtle">{current} / {goal}</p>
                </div>
                <div className="rounded-full bg-amber-100 px-3 py-1 text-sm font-black text-amber-700 dark:bg-amber-950 dark:text-amber-100">+{quest.xp_reward} XP</div>
              </div>
            </div>
          );
        })}
      </section>

      {!auth.user && <p className="text-muted">Увійди, щоб відстежувати свій прогрес у квестах.</p>}
    </div>
  );
}
