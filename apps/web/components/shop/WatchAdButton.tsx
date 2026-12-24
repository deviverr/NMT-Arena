"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Coins, PlayCircle, RefreshCw, ShieldOff } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { HouseSpot } from "@/components/shop/HouseSpot";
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

// Opt-in rewarded ad → гривеньки. The button is always shown; when Google has no ad or the
// ad script is blocked (ad blockers), clicking explains how to allow ads instead. We never
// try to circumvent blockers (proxying/obfuscating AdSense violates AdSense policies).
export function WatchAdButton({ adClient, testMode, enabled, remaining: initialRemaining, reward, className }: Props) {
  const router = useRouter();
  const [remaining, setRemaining] = useState(initialRemaining);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [spotOpen, setSpotOpen] = useState(false);
  const nonceRef = useRef<{ token: string; startedAt: number; minMs: number } | null>(null);

  async function claim() {
    const nonce = nonceRef.current;
    nonceRef.current = null;
    if (!nonce) return;
    // The server refuses grants earlier than the minimum watch time after /start.
    const wait = nonce.startedAt + nonce.minMs + 300 - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    try {
      const res = await fetch("/api/bonus/claim", {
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

  async function startNonce(): Promise<boolean> {
    const res = await fetch("/api/bonus/start", { method: "POST" });
    const data = (await res.json().catch(() => ({}))) as { nonce?: string; min_watch_ms?: number; remaining?: number; error?: string };
    if (!res.ok || !data.nonce) {
      if (typeof data.remaining === "number") setRemaining(data.remaining);
      throw new Error(data.error ?? "Бонус зараз недоступний");
    }
    nonceRef.current = { token: data.nonce, startedAt: Date.now(), minMs: data.min_watch_ms ?? 15_000 };
    return true;
  }

  async function watch() {
    setBusy(true);
    setMessage(null);
    try {
      await startNonce();
      if (!ad.show()) {
        nonceRef.current = null;
        throw new Error("Реклама зараз недоступна");
      }
    } catch (err) {
      setBusy(false);
      setMessage({ tone: "err", text: err instanceof Error ? err.message : "Помилка" });
    }
  }

  // Ad script blocked: show our own first-party spot for the same time, same reward and limit.
  async function watchSpot() {
    setBusy(true);
    setMessage(null);
    try {
      await startNonce();
      setSpotOpen(true);
    } catch (err) {
      setBusy(false);
      setMessage({ tone: "err", text: err instanceof Error ? err.message : "Помилка" });
    }
  }

  function closeSpot(completed: boolean) {
    setSpotOpen(false);
    if (completed) return void claim();
    nonceRef.current = null;
    setBusy(false);
  }

  function onButton() {
    if (ad.hasAd) return void watch();
    // No Google ad (not configured, blocked by an extension or no fill yet): use our own spot.
    if (!adClient || ad.status === "blocked" || ad.status === "unavailable") return void watchSpot();
    setMessage({ tone: "err", text: "Завантажуємо — зачекай кілька секунд і натисни ще раз." });
  }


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
      {remaining > 0 ? (
        <button type="button" onClick={onButton} disabled={busy} className={cn("arena-button mt-4 w-full disabled:opacity-60", !ad.hasAd && "opacity-80")}>
          <Coins className="size-5" aria-hidden />
          {busy ? "Завантаження…" : `Подивитись рекламу · +₴ ${reward}`}
        </button>
      ) : (
        <p className="mt-3 text-sm text-muted">На сьогодні ліміт вичерпано — повертайся завтра.</p>
      )}
      {ad.status === "blocked" && remaining > 0 && !message && (
        <p className="mt-2 text-xs text-muted">Реклама Google заблокована — покажемо коротку підказку від НМТ Арени замість неї, винагорода та сама.</p>
      )}
      {busy && !ad.hasAd && !spotOpen && <p className="mt-3 text-sm font-bold text-muted">Нараховуємо винагороду…</p>}
      {message && (
        <p className={cn("mt-3 text-sm font-bold", message.tone === "ok" ? "text-accent" : "text-danger")}>{message.text}</p>
      )}
      <BottomSheet open={spotOpen} onClose={() => closeSpot(false)} title={`Бонус +₴ ${reward}`}>
        {spotOpen && (
          <HouseSpot
            seconds={Math.ceil((nonceRef.current?.minMs ?? 15_000) / 1000)}
            reward={reward}
            onDone={() => closeSpot(true)}
            onShowHelp={() => {
              closeSpot(false);
              setHelpOpen(true);
            }}
          />
        )}
      </BottomSheet>
      <BottomSheet open={helpOpen} onClose={() => setHelpOpen(false)} title="Дозволь рекламу на НМТ Арені">
        <div className="grid gap-3 text-sm">
          <p className="flex items-start gap-2">
            <ShieldOff className="mt-0.5 size-5 shrink-0 text-coin" aria-hidden />
            Блокувальник реклами не дає завантажити відео від Google, тому винагороду нарахувати не можемо.
            Реклама показується лише коли ти сам натискаєш кнопку — і тільки безпечна для школярів.
          </p>
          <ol className="list-decimal space-y-1.5 pl-5">
            <li>Натисни на іконку блокувальника праворуч від адресного рядка (AdBlock, uBlock Origin, AdGuard, Brave Shields…).</li>
            <li>Вибери «Не запускати на цьому сайті» / «Вимкнути на nmt-arena.fun» / «Додати в білий список».</li>
            <li>Повернись сюди й натисни «Перевірити знову».</li>
          </ol>
          <p className="text-muted">У браузері Brave: натисни на лева в адресному рядку й вимкни Shields для цього сайту.</p>
          <button type="button" className="arena-button" onClick={() => window.location.reload()}>
            <RefreshCw className="size-4" aria-hidden /> Перевірити знову
          </button>
        </div>
      </BottomSheet>
    </section>
  );
}
