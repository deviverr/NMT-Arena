"use client";

import { useState } from "react";
import { Backpack, Clock, Coins, ShieldCheck } from "lucide-react";
import type { CoinPack } from "@/components/shop/cosmetics";

// Posts to /api/payments/checkout, then auto-submits a form to LiqPay's hosted checkout.
export function BackpackShop({ packs, authed, enabled = true }: { packs: CoinPack[]; authed: boolean; enabled?: boolean }) {
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function buy(packId: number) {
    setBusyId(packId);
    setError(null);
    try {
      const res = await fetch("/api/payments/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind: "backpack", ref_id: packId })
      });
      const data = (await res.json().catch(() => ({}))) as { url?: string; data?: string; signature?: string; error?: string };
      if (!res.ok || !data.url) throw new Error(data.error ?? "Оплата недоступна");

      const form = document.createElement("form");
      form.method = "POST";
      form.action = data.url;
      form.target = "_blank";
      for (const [name, value] of Object.entries({ data: data.data, signature: data.signature })) {
        const input = document.createElement("input");
        input.type = "hidden";
        input.name = name;
        input.value = value ?? "";
        form.appendChild(input);
      }
      document.body.appendChild(form);
      form.submit();
      form.remove();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Помилка");
    } finally {
      setBusyId(null);
    }
  }

  if (packs.length === 0) return null;

  return (
    <section aria-label="Рюкзаки з гривеньками" className="space-y-4">
      <div className="flex flex-col gap-2 rounded-3xl bg-coin-soft p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-center gap-2 font-bold text-coin">
          <ShieldCheck className="size-5 shrink-0" aria-hidden />
          Фіксований вміст — жодних випадкових скриньок. Оплата через LiqPay.
        </p>
        {!enabled && (
          <span className="inline-flex items-center gap-1 self-start rounded-full bg-card px-3 py-1 text-xs font-black text-muted sm:self-auto">
            <Clock className="size-3.5" aria-hidden />Оплата скоро
          </span>
        )}
      </div>
      {error && <p role="alert" className="rounded-2xl bg-danger-soft px-4 py-3 text-sm font-bold text-danger">{error}</p>}
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {packs.map((pack, i) => (
          <li
            key={pack.id}
            className="flex flex-col overflow-hidden rounded-3xl border-2 border-amber-300 bg-card dark:border-amber-400/40"
          >
            <div className="h-1.5 bg-gradient-to-r from-amber-300 via-yellow-400 to-orange-500" aria-hidden />
            <div className="flex flex-1 flex-col p-4 text-center">
              <div className="relative flex min-h-[8.5rem] items-center justify-center overflow-hidden rounded-2xl bg-[radial-gradient(circle_at_50%_30%,#fde68a_0%,rgb(var(--coin-soft))_65%)] dark:bg-[radial-gradient(circle_at_50%_30%,rgba(251,191,36,.25)_0%,rgb(var(--coin-soft))_70%)]">
                <Backpack className="size-14 text-amber-700 drop-shadow dark:text-amber-200" style={{ transform: `scale(${1 + i * 0.08})` }} aria-hidden />
                <span className="absolute right-3 top-3 grid size-9 place-items-center rounded-full bg-amber-400 text-amber-950 shadow ring-4 ring-card">
                  <Coins className="size-4" aria-hidden />
                </span>
              </div>
              <p className="mt-3 font-black">{pack.name_ua}</p>
              {pack.description_ua && <p className="mt-0.5 text-sm text-muted">{pack.description_ua}</p>}
              <p className="mt-2 flex items-center justify-center gap-1.5 text-2xl font-black tabular-nums text-coin">
                <Coins className="size-5" aria-hidden />{pack.coin_amount.toLocaleString("uk-UA")}
              </p>
              <div className="mt-auto pt-3">
                {enabled ? (
                  <button
                    type="button"
                    disabled={!authed || busyId === pack.id}
                    onClick={() => buy(pack.id)}
                    className="arena-button w-full disabled:opacity-60"
                  >
                    {busyId === pack.id ? "…" : !authed ? "Увійди, щоб купити" : `${Number(pack.price_uah).toFixed(0)} грн`}
                  </button>
                ) : (
                  <p className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-inset text-sm font-black text-subtle">
                    <Clock className="size-4" aria-hidden />{Number(pack.price_uah).toFixed(0)} грн · скоро
                  </p>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
