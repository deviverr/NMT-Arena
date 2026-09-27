"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BadgeCheck } from "lucide-react";

export function F2PBadgeCard({
  owned,
  donor,
  price,
  coinOnlyOwned,
  coinOnlyTotal
}: {
  owned: boolean;
  donor: boolean;
  price: number;
  coinOnlyOwned: number;
  coinOnlyTotal: number;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const complete = coinOnlyTotal === 0 || coinOnlyOwned >= coinOnlyTotal;

  async function buy() {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/shop/badge/buy", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ badge_slug: "f2p" })
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Не вдалося отримати бейдж");
      setMessage("Бейдж додано");
      window.dispatchEvent(new Event("nmt-arena:summary-refresh"));
      router.refresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Помилка");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="arena-card flex flex-col">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="grid size-12 place-items-center rounded-2xl bg-emerald-100 text-2xl dark:bg-emerald-950">🆓</div>
          <div>
            <h2 className="text-lg font-black">F2P Легенда</h2>
            <p className="text-sm text-subtle">
              {donor ? "Донатерська ціна увімкнена." : "Збери всі прикраси за гривеньки, щоб забрати бейдж."}
            </p>
          </div>
        </div>
        <BadgeCheck className="size-6 text-accent" />
      </div>
      <div className="mt-4 h-3 overflow-hidden rounded-full bg-arena-100 dark:bg-arena-900">
        <div className="h-full rounded-full bg-gradient-to-r from-arena-500 to-amber-400" style={{ width: `${coinOnlyTotal === 0 ? 100 : Math.round((coinOnlyOwned / coinOnlyTotal) * 100)}%` }} />
      </div>
      <p className="mb-4 mt-2 text-sm font-bold text-muted">{coinOnlyOwned}/{coinOnlyTotal} монетних прикрас</p>
      <button type="button" onClick={buy} disabled={busy || owned || (!donor && !complete)} className="arena-button mt-auto w-full disabled:opacity-60">
        {owned ? "Уже в колекції" : donor ? `Купити за ₴ ${price.toLocaleString("uk-UA")}` : complete ? "Забрати бейдж" : "Поки недоступно"}
      </button>
      {message && <p className="mt-3 text-sm font-bold text-accent">{message}</p>}
    </section>
  );
}
