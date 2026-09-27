"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatDate } from "@/components/ui/format";

type Donation = {
  id?: string;
  donor_name?: string | null;
  name?: string | null;
  username?: string | null;
  message?: string | null;
  amount?: number | string | null;
  currency?: string | null;
  created_at?: string | null;
  date?: string | null;
};

function normalize(data: unknown): Donation[] {
  if (Array.isArray(data)) return data as Donation[];
  if (data && typeof data === "object") {
    const d = data as Record<string, unknown>;
    for (const key of ["donations", "items", "rows", "data"]) if (Array.isArray(d[key])) return d[key] as Donation[];
  }
  return [];
}

export function SupportersWall({ showAmounts = true, limit = 30 }: { showAmounts?: boolean; limit?: number }) {
  const [items, setItems] = useState<Donation[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(`/api/donations/recent?limit=${limit}`, { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data) => active && setItems(normalize(data).slice(0, limit)))
      .catch(() => active && (setFailed(true), setItems([])));
    return () => {
      active = false;
    };
  }, [limit]);

  if (items === null) {
    return (
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="Завантаження">
        {Array.from({ length: 3 }, (_, i) => (
          <li key={i} className="h-20 animate-pulse rounded-3xl bg-arena-50 dark:bg-arena-950" />
        ))}
      </ul>
    );
  }
  if (items.length === 0) {
    return <p className="text-slate-600 dark:text-arena-100/80">{failed ? "Не вдалося завантажити список. Спробуй пізніше." : "Тут з’являться імена тих, хто підтримав проєкт. Можеш стати першим 💚"}</p>;
  }
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((d, i) => {
        const name = d.username ? `@${d.username}` : d.donor_name || d.name || "Анонім";
        const amount = Number(d.amount);
        return (
          <li key={d.id ?? i} className="rounded-3xl bg-emerald-50 p-4 dark:bg-emerald-950/50">
            <div className="flex items-center justify-between gap-2">
              {d.username ? (
                <Link href={`/profile/${d.username}`} className="truncate font-black hover:underline">
                  💚 {name}
                </Link>
              ) : (
                <span className="truncate font-black">💚 {name}</span>
              )}
              {showAmounts && Number.isFinite(amount) && amount > 0 && (
                <span className="shrink-0 text-sm font-bold text-emerald-800 dark:text-emerald-200">
                  {amount.toLocaleString("uk-UA")} {d.currency ?? ""}
                </span>
              )}
            </div>
            {d.message && <p className="mt-1 line-clamp-3 break-words text-sm text-slate-700 dark:text-slate-200">«{d.message}»</p>}
            {(d.created_at ?? d.date) && <p className="mt-1 text-xs text-slate-500">{formatDate(d.created_at ?? d.date)}</p>}
          </li>
        );
      })}
    </ul>
  );
}
