"use client";

import { useCallback, useEffect, useState } from "react";
import { Award, Target, Trophy, Users } from "lucide-react";
import { Reveal } from "@/components/shared/Reveal";

export type LiveStats = {
  players: number;
  sessions: number;
  badgesGiven: number;
};

type SummaryResponse = {
  stats?: Partial<LiveStats>;
};

function normalizeStats(stats: Partial<LiveStats> | undefined, fallback: LiveStats): LiveStats {
  return {
    players: Number(stats?.players ?? fallback.players ?? 0),
    sessions: Number(stats?.sessions ?? fallback.sessions ?? 0),
    badgesGiven: Number(stats?.badgesGiven ?? fallback.badgesGiven ?? 0)
  };
}

function useLiveStats(initial: LiveStats) {
  const [stats, setStats] = useState(initial);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/live-summary", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as SummaryResponse;
      setStats((current) => normalizeStats(data.stats, current));
    } catch {
      // Keep the server-rendered numbers if the live request is unavailable.
    }
  }, []);

  useEffect(() => {
    void refresh();
    const interval = window.setInterval(refresh, 15_000);
    const onFocus = () => void refresh();
    const onVisibility = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("nmt-arena:summary-refresh", onFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("nmt-arena:summary-refresh", onFocus);
    };
  }, [refresh]);

  return stats;
}

export function LiveHeroStats({ initial }: { initial: LiveStats }) {
  const stats = useLiveStats(initial);
  return (
    <div className="mx-auto mt-10 grid max-w-sm grid-cols-3 gap-3">
      {[
        ["Гравців", stats.players],
        ["Тестів", stats.sessions],
        ["Бейджів", stats.badgesGiven]
      ].map(([label, value]) => (
        <div key={label} className="rounded-2xl border border-white/80 bg-card/70 p-3 shadow-sm backdrop-blur-sm dark:border-arena-900">
          <p className="text-2xl font-black tabular-nums text-arena-800 dark:text-arena-100">{Number(value).toLocaleString("uk-UA")}</p>
          <p className="text-xs font-bold uppercase text-subtle">{label}</p>
        </div>
      ))}
    </div>
  );
}

export function LivePlatformStats({ initial, subjectCount }: { initial: LiveStats; subjectCount: number }) {
  const stats = useLiveStats(initial);
  const cards = [
    { icon: Users, label: "Гравців на Арені", value: stats.players, tone: "text-accent" },
    { icon: Target, label: "Тестів пройдено", value: stats.sessions, tone: "text-violet-600 dark:text-violet-300" },
    { icon: Award, label: "Бейджів отримано", value: stats.badgesGiven, tone: "text-amber-600 dark:text-amber-300" },
    { icon: Trophy, label: "Предметів НМТ", value: subjectCount, tone: "text-emerald-600 dark:text-emerald-300" }
  ];

  return (
    <Reveal className="grid gap-4 rounded-3xl border border-line bg-card/80 p-6 shadow-soft backdrop-blur sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((s) => (
        <div key={s.label} className="flex items-center gap-3">
          <span className={`grid size-11 place-items-center rounded-2xl bg-arena-50 dark:bg-arena-950 ${s.tone}`}>
            <s.icon className="size-5" aria-hidden />
          </span>
          <div>
            <div className="animate-pop text-2xl font-black tabular-nums">{s.value.toLocaleString("uk-UA")}</div>
            <div className="text-sm text-muted">{s.label}</div>
          </div>
        </div>
      ))}
    </Reveal>
  );
}
