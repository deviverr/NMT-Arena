"use client";

import { useEffect, useMemo, useState } from "react";
import type { LeaderboardRow } from "@nmt-arena/shared";
import { createBrowserSupabase } from "@/lib/supabase/client";
import { getPublicEnv } from "@/lib/env";
import { formatXP } from "@/lib/utils";
import { RankBadge } from "@/components/shared/RankBadge";
import { SanctionMark, SupporterMark } from "@/components/ui/UserMarks";

export function LeaderboardTable({ initialRows, currentUserId, showSchool }: { initialRows: LeaderboardRow[]; currentUserId?: string; showSchool: boolean }) {
  const [rows, setRows] = useState(initialRows);
  const supabase = useMemo(() => createBrowserSupabase(), []);

  useEffect(() => {
    if (!getPublicEnv().realtimeEnabled) return;
    const channel = supabase
      .channel("leaderboard-updates")
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "profiles" }, (payload) => {
        setRows((current) =>
          current
            .map((row) => (row.id === payload.new.id ? { ...row, total_xp: Number(payload.new.total_xp), current_rank: String(payload.new.current_rank), current_streak: Number(payload.new.current_streak) } : row))
            .sort((a, b) => b.total_xp - a.total_xp)
            .map((row, index) => ({ ...row, global_rank: index + 1 }))
        );
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase]);

  if (rows.length === 0) {
    return <div className="arena-card text-center font-semibold text-muted">Поки що ніхто не набрав XP. Стань першим у рейтингу.</div>;
  }

  return (
    <>
    {/* Phones: compact ranked cards */}
    <ol className="space-y-2 md:hidden">
      {rows.map((row) => {
        const me = row.id === currentUserId;
        const medal = row.global_rank === 1 ? "🥇" : row.global_rank === 2 ? "🥈" : row.global_rank === 3 ? "🥉" : null;
        return (
          <li key={row.id}>
            <a
              href={`/profile/${row.username}`}
              className={`flex min-h-16 items-center gap-3 rounded-2xl border p-3 transition active:scale-[0.99] ${me ? "border-arena-400 bg-accent-soft" : "border-line bg-card"}`}
            >
              <span className="grid w-9 shrink-0 place-items-center text-lg font-black text-accent-soft-fg tabular-nums">{medal ?? row.global_rank}</span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1 truncate font-extrabold" style={row.name_color_css ? { color: row.name_color_css } : undefined}>
                  <span className="truncate">{row.display_name ?? row.username}</span>
                  {row.is_supporter && <SupporterMark />}
                  {row.has_sanction && <SanctionMark />}
                </span>
                <span className="block truncate text-xs font-semibold text-subtle">@{row.username} · {row.tests_completed} тестів · 🔥 {row.current_streak}</span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block font-black text-amber-600 tabular-nums dark:text-amber-300">{formatXP(row.total_xp)}</span>
                <span className="block text-[11px] font-bold text-subtle">XP</span>
              </span>
            </a>
          </li>
        );
      })}
    </ol>
    <div className="hidden overflow-hidden rounded-3xl border border-line bg-card shadow-sm md:block">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left">
          <thead className="bg-arena-50 text-sm text-arena-800 dark:bg-arena-950 dark:text-arena-100">
            <tr>
              <th className="px-4 py-3">#</th>
              <th className="px-4 py-3">Імʼя</th>
              {showSchool && <th className="px-4 py-3">Школа</th>}
              <th className="px-4 py-3">Ранг</th>
              <th className="px-4 py-3">XP</th>
              <th className="px-4 py-3">Тести</th>
              <th className="px-4 py-3">Стрік</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className={row.id === currentUserId ? "bg-arena-50 dark:bg-arena-950/60" : "border-t border-line"}>
                <td className="px-4 py-4 font-black text-arena-700 dark:text-arena-100">{row.global_rank}</td>
                <td className="px-4 py-4">
                  <div className="flex items-center gap-1 font-extrabold" style={row.name_color_css ? { color: row.name_color_css } : undefined}>
                    <a href={`/profile/${row.username}`} className="hover:underline">{row.display_name ?? row.username}</a>
                    {row.is_supporter && <SupporterMark />}
                    {row.has_sanction && <SanctionMark />}
                  </div>
                  <div className="text-sm text-subtle">@{row.username}</div>
                </td>
                {showSchool && <td className="px-4 py-4 text-sm">{row.school ?? "Не вказано"}</td>}
                <td className="px-4 py-4"><RankBadge totalXp={row.total_xp} /></td>
                <td className="px-4 py-4 font-black text-amber-600 dark:text-amber-300">{formatXP(row.total_xp)}</td>
                <td className="px-4 py-4">{row.tests_completed}</td>
                <td className="px-4 py-4">🔥 {row.current_streak}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
    </>
  );
}
