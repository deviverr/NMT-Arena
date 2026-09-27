"use client";

import { useEffect, useState } from "react";
import { CalendarClock } from "lucide-react";

type Season = {
  id: string;
  slug: string;
  name_ua: string;
  kind: string;
  starts_at: string;
  ends_at: string;
  status: string;
  is_active: boolean;
};

function inputDate(value: string) {
  return value ? value.slice(0, 16) : "";
}

export function SeasonManager() {
  const [items, setItems] = useState<Season[]>([]);
  const [form, setForm] = useState({
    slug: "monthly-current",
    name_ua: "Місячний івент підготовки",
    kind: "micro",
    starts_at: inputDate(new Date().toISOString()),
    ends_at: inputDate(new Date(Date.now() + 30 * 86_400_000).toISOString()),
    status: "active"
  });
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function telegramHeaders(): HeadersInit {
    const initData = window.Telegram?.WebApp?.initData;
    return initData ? { "x-telegram-init-data": initData } : {};
  }

  async function load() {
    const res = await fetch("/api/admin/seasons", { headers: telegramHeaders() });
    const data = (await res.json().catch(() => ({}))) as { seasons?: Season[]; error?: string };
    if (!res.ok) throw new Error(data.error ?? "Не вдалося завантажити");
    setItems(data.seasons ?? []);
  }

  useEffect(() => {
    void load().catch((err) => setMessage(err instanceof Error ? err.message : "Помилка"));
  }, []);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/seasons", {
        method: "POST",
        headers: { "content-type": "application/json", ...telegramHeaders() },
        body: JSON.stringify({
          ...form,
          starts_at: new Date(form.starts_at).toISOString(),
          ends_at: new Date(form.ends_at).toISOString()
        })
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Не вдалося зберегти");
      setMessage("Сезон збережено");
      await load();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Помилка");
    } finally {
      setBusy(false);
    }
  }

  async function action(season_id: string, action: "activate" | "end" | "archive") {
    const res = await fetch("/api/admin/seasons", { method: "POST", headers: { "content-type": "application/json", ...telegramHeaders() }, body: JSON.stringify({ season_id, action }) });
    if (!res.ok) setMessage("Не вдалося оновити сезон");
    await load();
  }

  return (
    <section className="arena-card">
      <div className="flex items-center gap-2">
        <CalendarClock className="size-5 text-accent" />
        <h2 className="text-2xl font-black">Сезони</h2>
      </div>
      <form onSubmit={save} className="mt-4 grid gap-3 md:grid-cols-2">
        <input className="min-h-11 rounded-2xl border border-line-strong px-4 dark:bg-surface-input" value={form.slug} onChange={(e) => setForm((v) => ({ ...v, slug: e.target.value }))} />
        <input className="min-h-11 rounded-2xl border border-line-strong px-4 dark:bg-surface-input" value={form.name_ua} onChange={(e) => setForm((v) => ({ ...v, name_ua: e.target.value }))} />
        <select className="min-h-11 rounded-2xl border border-line-strong px-4 dark:bg-surface-input" value={form.kind} onChange={(e) => setForm((v) => ({ ...v, kind: e.target.value }))}>
          <option value="macro">НМТ цикл</option>
          <option value="micro">Місячна подія</option>
        </select>
        <select className="min-h-11 rounded-2xl border border-line-strong px-4 dark:bg-surface-input" value={form.status} onChange={(e) => setForm((v) => ({ ...v, status: e.target.value }))}>
          <option value="draft">draft</option>
          <option value="active">active</option>
          <option value="ended">ended</option>
          <option value="archived">archived</option>
        </select>
        <input type="datetime-local" className="min-h-11 rounded-2xl border border-line-strong px-4 dark:bg-surface-input" value={form.starts_at} onChange={(e) => setForm((v) => ({ ...v, starts_at: e.target.value }))} />
        <input type="datetime-local" className="min-h-11 rounded-2xl border border-line-strong px-4 dark:bg-surface-input" value={form.ends_at} onChange={(e) => setForm((v) => ({ ...v, ends_at: e.target.value }))} />
        <button className="arena-button md:col-span-2" disabled={busy}>{busy ? "..." : "Зберегти сезон"}</button>
      </form>
      {message && <p className="mt-3 text-sm font-bold text-accent">{message}</p>}
      <div className="mt-4 grid gap-3">
        {items.map((season) => (
          <div key={season.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-arena-50 p-3 dark:bg-arena-950">
            <div>
              <p className="font-black">{season.name_ua}</p>
              <p className="text-sm text-subtle">{season.slug} · {season.kind} · {season.status} · {new Date(season.starts_at).toLocaleDateString("uk-UA")} - {new Date(season.ends_at).toLocaleDateString("uk-UA")}</p>
            </div>
            <div className="flex gap-2">
              <button type="button" className="rounded-xl bg-arena-500 px-3 py-2 text-sm font-bold text-white" onClick={() => action(season.id, "activate")}>active</button>
              <button type="button" className="rounded-xl bg-amber-500 px-3 py-2 text-sm font-bold text-white" onClick={() => action(season.id, "end")}>end</button>
              <button type="button" className="rounded-xl bg-slate-700 px-3 py-2 text-sm font-bold text-white" onClick={() => action(season.id, "archive")}>archive</button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
