"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Coins, PlayCircle } from "lucide-react";
import { useRewardedAd } from "@/components/ads/useRewardedAd";
import { cn } from "@/lib/utils";

type Props = {
  adClient: string;
  testMode: boolean;
  enabled: boolean;
  remaining: number;
  reward: number;
  className?: string;
};

// Opt-in rewarded ad → гривеньки. Renders only when an ad is actually available
// (beforeReward fired) or while showing a result; otherwise it stays hidden.
export function WatchAdButton({ adClient, testMode, enabled, remaining: initialRemaining, reward, className }: Props) {
  const router = useRouter();
  const [remaining, setRemaining] = useState(initialRemaining);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const nonceRef = useRef<{ token: string; startedAt: number; minMs: number } | null>(null);

  async function claim() {
    const nonce = nonceRef.current;
    nonceRef.current = null;
    if (!nonce) return;
    // The server refuses grants earlier than the minimum watch time after /start.
    const wait = nonce.startedAt + nonce.minMs + 300 - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    try {
      const res = await fetch("/api/ads/reward", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ nonce: nonce.token })
      });
      const data = (await res.json().catch(() => ({}))) as { coins_earned?: number; remaining?: number; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Не вдалося нарахувати");
      setRemaining(data.remaining ?? Math.max(0, remaining - 1));
      setMessage({ tone: "ok", text: `+₴ ${data.coins_earned ?? reward} — дякуємо!` });
      window.dispatchEvent(new Event("nmt-arena:summary-refresh"));
      router.refresh();
    } catch (err) {
      setMessage({ tone: "err", text: err instanceof Error ? err.message : "Помилка" });
    } finally {
      setBusy(false);
    }
  }

  const ad = useRewardedAd({
    client: adClient,
    testMode,
    enabled: enabled && Boolean(adClient) && initialRemaining > 0,
    onViewed: () => void claim(),
    onDismissed: () => {
      nonceRef.current = null;
      setBusy(false);
      setMessage({ tone: "err", text: "Рекламу закрито раніше — винагороди немає." });
    }
  });

  async function watch() {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/ads/start", { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as { nonce?: string; min_watch_ms?: number; remaining?: number; error?: string };
      if (!res.ok || !data.nonce) {
        if (typeof data.remaining === "number") setRemaining(data.remaining);
        throw new Error(data.error ?? "Реклама зараз недоступна");
      }
      nonceRef.current = { token: data.nonce, startedAt: Date.now(), minMs: data.min_watch_ms ?? 15_000 };
      if (!ad.show()) {
        nonceRef.current = null;
        throw new Error("Реклама зараз недоступна");
      }
    } catch (err) {
      setBusy(false);
      setMessage({ tone: "err", text: err instanceof Error ? err.message : "Помилка" });
    }
  }

  if (!ad.hasAd && !message && !busy) return null;

  return (
    <section className={cn("arena-card flex flex-col", className)} aria-live="polite">
      <div className="flex items-start gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-coin-soft text-coin">
          <PlayCircle className="size-6" aria-hidden />
        </span>
        <div className="min-w-0">
          <h2 className="text-lg font-black">Рекламний рюкзак</h2>
          <p className="text-sm text-muted">Переглянь коротку рекламу — отримай ₴ {reward}. Сьогодні лишилось: {remaining}.</p>
        </div>
      </div>
      {ad.hasAd && remaining > 0 && (
        <button type="button" onClick={watch} disabled={busy} className="arena-button mt-4 w-full disabled:opacity-60">
          <Coins className="size-5" aria-hidden />
          {busy ? "Завантаження…" : `Подивитись рекламу · +₴ ${reward}`}
        </button>
      )}
      {busy && !ad.hasAd && <p className="mt-3 text-sm font-bold text-muted">Нараховуємо винагороду…</p>}
      {message && (
        <p className={cn("mt-3 text-sm font-bold", message.tone === "ok" ? "text-accent" : "text-danger")}>{message.text}</p>
      )}
    </section>
  );
}
