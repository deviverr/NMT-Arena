"use client";

import { CalendarDays, Flag, Sparkles, Trophy } from "lucide-react";
import type { Season, SeasonTier, SeasonProgress } from "@/app/seasons/page";

function daysLeft(endsAt: string): number {
  return Math.max(0, Math.ceil((new Date(endsAt).getTime() - Date.now()) / 86_400_000));
}

function percentElapsed(startsAt: string, endsAt: string): number {
  const start = new Date(startsAt).getTime();
  const end = new Date(endsAt).getTime();
  const now = Date.now();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0;
  return Math.min(100, Math.max(0, Math.round(((now - start) / (end - start)) * 100)));
}

export function SeasonTrack({
  season,
  tiers,
  progress
}: {
  season: Season;
  tiers: SeasonTier[];
  progress: SeasonProgress | null;
}) {
  const xp = progress?.xp_in_season ?? 0;
  const isCycle = season.kind === "macro";
  const visibleMilestones = tiers.filter((tier) => tier.track === "free").sort((a, b) => a.xp_required - b.xp_required);
  const maxXp = visibleMilestones.reduce((m, tier) => Math.max(m, tier.xp_required), 1);
  const xpPercent = Math.min(100, Math.round((xp / maxXp) * 100));
  const timePercent = percentElapsed(season.starts_at, season.ends_at);

  return (
    <section className={`arena-card relative overflow-hidden ${isCycle ? "bg-gradient-to-br from-card via-arena-50 to-amber-50 dark:via-[#13251b] dark:to-[#2b210f]" : "bg-gradient-to-br from-card via-emerald-50 to-sky-50 dark:via-[#112019] dark:to-[#101a24]"}`}>
      <div className="pointer-events-none absolute -right-12 -top-14 size-40 rounded-full bg-arena-200/40 blur-2xl dark:bg-arena-700/20" />
      <div className="relative flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full bg-card/75 px-3 py-1 text-xs font-black uppercase text-arena-700 ring-1 ring-line dark:text-arena-100">
            {isCycle ? <CalendarDays className="size-3.5" /> : <Sparkles className="size-3.5" />}
            {isCycle ? "НМТ цикл" : "Місячна подія"}
          </span>
          <h2 className="mt-3 text-3xl font-black">{season.name_ua}</h2>
          <p className="mt-2 max-w-2xl text-muted">
            {isCycle
              ? "Головний таймер підготовки до НМТ. Він показує, скільки часу залишилось до фінішу циклу."
              : "Безкоштовна подія: проходь тести, набирай XP і відкривай візуальні віхи прогресу без преміуму та оплат."}
          </p>
        </div>
        <div className="min-w-36 rounded-3xl bg-card/80 p-4 text-center shadow-sm ring-1 ring-line">
          <p className="text-4xl font-black tabular-nums text-arena-700 dark:text-arena-100">{daysLeft(season.ends_at)}</p>
          <p className="text-sm font-bold text-subtle">днів залишилось</p>
        </div>
      </div>

      <div className="relative mt-6">
        <div className="flex items-center justify-between text-sm font-bold text-muted">
          <span>{new Date(season.starts_at).toLocaleDateString("uk-UA")}</span>
          <span>{timePercent}% часу минуло</span>
          <span>{new Date(season.ends_at).toLocaleDateString("uk-UA")}</span>
        </div>
        <div className="mt-2 h-3 overflow-hidden rounded-full bg-card/80 ring-1 ring-line">
          <div className="h-full rounded-full bg-gradient-to-r from-arena-500 via-emerald-400 to-amber-400 transition-all" style={{ width: `${timePercent}%` }} />
        </div>
        {!isCycle && (
          <div className="mt-3">
            <div className="flex items-center justify-between text-xs font-black uppercase text-subtle">
              <span>{xp.toLocaleString("uk-UA")} XP у події</span>
              <span>{xpPercent}% до останньої віхи</span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-card/70 ring-1 ring-line">
              <div className="h-full rounded-full bg-arena-500 transition-all" style={{ width: `${xpPercent}%` }} />
            </div>
          </div>
        )}
      </div>

      {!isCycle && visibleMilestones.length > 0 && (
        <div className="relative mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {visibleMilestones.map((tier) => {
            const reached = xp >= tier.xp_required;
            return (
              <div key={tier.id} className={`rounded-2xl border p-4 ${reached ? "border-arena-300 bg-arena-50 dark:border-arena-700 dark:bg-arena-950" : "border-line bg-card/75"}`}>
                <div className="flex items-center justify-between gap-2">
                  <Trophy className={reached ? "size-5 text-amber-500" : "size-5 text-subtle"} />
                  <span className="text-xs font-black uppercase text-subtle">{tier.xp_required.toLocaleString("uk-UA")} XP</span>
                </div>
                <p className="mt-3 font-black">{reached ? "Віха відкрита" : "Наступна віха"}</p>
                <p className="mt-1 text-sm text-subtle">
                  {reached ? "Ця подія вже зарахувала твій прогрес." : `${Math.max(0, tier.xp_required - xp).toLocaleString("uk-UA")} XP залишилось`}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {isCycle && (
        <div className="relative mt-5 grid gap-3 sm:grid-cols-3">
          {[
            ["Старт", new Date(season.starts_at).toLocaleDateString("uk-UA")],
            ["Сьогодні", new Date().toLocaleDateString("uk-UA")],
            ["Фініш", new Date(season.ends_at).toLocaleDateString("uk-UA")]
          ].map(([label, value]) => (
            <div key={label} className="flex items-center gap-3 rounded-2xl bg-card/75 p-4 ring-1 ring-line">
              <Flag className="size-5 text-arena-600 dark:text-arena-200" />
              <div>
                <p className="text-xs font-black uppercase text-subtle">{label}</p>
                <p className="font-black">{value}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
