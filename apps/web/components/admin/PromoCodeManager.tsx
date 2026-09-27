"use client";

import { useEffect, useState } from "react";
import { Gift, RefreshCw } from "lucide-react";

type PromoCode = {
  id: string;
  code: string;
  description: string | null;
  reward: { coins?: number; cosmetic_ids?: number[]; badge_slugs?: string[] };
  redeemed_count: number;
  max_redemptions: number | null;
  is_active: boolean;
  expires_at: string | null;
};

export function PromoCodeManager() {
  const [items, setItems] = useState<PromoCode[]>([]);
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [coins, setCoins] = useState("100");
  const [badgeSlugs, setBadgeSlugs] = useState("");
  const [cosmeticIds, setCosmeticIds] = useState("");
  const [maxRedemptions, setMaxRedemptions] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  function telegramHeaders(): HeadersInit {
    const initData = window.Telegram?.WebApp?.initData;
    return initData ? { "x-telegram-init-data": initData } : {};
  }

  async function load() {
    const res = await fetch("/api/admin/promocodes", { headers: telegramHeaders() });
    const data = (await res.json().catch(() => ({}))) as { promo_codes?: PromoCode[]; error?: string };
    if (!res.ok) throw new Error(data.error ?? "Не вдалося завантажити");
    setItems(data.promo_codes ?? []);
  }

  useEffect(() => {
    void load().catch((err) => setMessage(err instanceof Error ? err.message : "Помилка"));
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const reward = {
        coins: Number(coins || 0),
        cosmetic_ids: cosmeticIds.split(",").map((x) => Number(x.trim())).filter(Boolean),
        badge_slugs: badgeSlugs.split(",").map((x) => x.trim()).filter(Boolean)
      };
      const res = await fetch("/api/admin/promocodes", {
        method: "POST",
        headers: { "content-type": "application/json", ...telegramHeaders() },
        body: JSON.stringify({
          code,
          description: description || null,
          reward,
          max_redemptions: maxRedemptions ? Number(maxRedemptions) : null,
          per_user_limit: 1,
          expires_at: expiresAt ? new Date(expiresAt).toISOString() : null,
          is_active: true
        })
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Не вдалося зберегти");
      setMessage("Промокод збережено");
      setCode("");
      await load();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Помилка");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="arena-card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Gift className="size-5 text-accent" />
          <h2 className="text-2xl font-black">Промокоди</h2>
        </div>
        <button type="button" onClick={() => void load()} className="arena-button-secondary text-sm"><RefreshCw className="size-4" />Оновити</button>
      </div>

      <form onSubmit={submit} className="mt-4 grid gap-3 md:grid-cols-2">
        <input className="min-h-11 rounded-2xl border border-line-strong px-4 dark:bg-surface-input" placeholder="Код" value={code} onChange={(e) => setCode(e.target.value)} required />
        <input className="min-h-11 rounded-2xl border border-line-strong px-4 dark:bg-surface-input" placeholder="Опис" value={description} onChange={(e) => setDescription(e.target.value)} />
        <input className="min-h-11 rounded-2xl border border-line-strong px-4 dark:bg-surface-input" placeholder="Гривеньки" value={coins} onChange={(e) => setCoins(e.target.value)} inputMode="numeric" />
        <input className="min-h-11 rounded-2xl border border-line-strong px-4 dark:bg-surface-input" placeholder="ID косметики через кому" value={cosmeticIds} onChange={(e) => setCosmeticIds(e.target.value)} />
        <input className="min-h-11 rounded-2xl border border-line-strong px-4 dark:bg-surface-input" placeholder="badge_slugs через кому" value={badgeSlugs} onChange={(e) => setBadgeSlugs(e.target.value)} />
        <input className="min-h-11 rounded-2xl border border-line-strong px-4 dark:bg-surface-input" placeholder="Макс. використань" value={maxRedemptions} onChange={(e) => setMaxRedemptions(e.target.value)} inputMode="numeric" />
        <input className="min-h-11 rounded-2xl border border-line-strong px-4 dark:bg-surface-input" type="datetime-local" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
        <button type="submit" className="arena-button" disabled={busy}>{busy ? "..." : "Зберегти промокод"}</button>
      </form>

      {message && <p className="mt-3 text-sm font-bold text-accent">{message}</p>}
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead><tr className="text-subtle"><th className="py-2">Код</th><th>Нагорода</th><th>Використано</th><th>Статус</th><th>До</th></tr></thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id} className="border-t border-line">
                <td className="py-3 font-mono font-black">{item.code}</td>
                <td>{JSON.stringify(item.reward)}</td>
                <td>{item.redeemed_count}{item.max_redemptions ? `/${item.max_redemptions}` : ""}</td>
                <td>{item.is_active ? "активний" : "вимкнений"}</td>
                <td>{item.expires_at ? new Date(item.expires_at).toLocaleString("uk-UA") : "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
