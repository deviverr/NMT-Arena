"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldAlert } from "lucide-react";

export function ReleaseResetActions({ telegramMode = false }: { telegramMode?: boolean }) {
  const router = useRouter();
  const [confirmation, setConfirmation] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function reset() {
    setBusy(true);
    setMessage(null);
    try {
      const telegramInitData = telegramMode ? window.Telegram?.WebApp?.initData : undefined;
      const res = await fetch("/api/admin/release-reset", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ confirmation, password, telegramInitData })
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Не вдалося скинути дані");
      setMessage("Релізні дані очищено.");
      router.refresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Помилка");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-3xl border border-red-200 bg-red-50 p-5 dark:border-red-900 dark:bg-red-950/40">
      <div className="flex items-start gap-3">
        <ShieldAlert className="mt-1 size-5 shrink-0 text-red-600 dark:text-red-300" />
        <div>
          <h2 className="text-xl font-black text-red-700 dark:text-red-200">Full release reset</h2>
          <p className="mt-1 text-sm text-red-700/80 dark:text-red-100/75">
            Видаляє сесії, XP/coin events, бейджі, прогрес викликів і сезонів; акаунти та профілі залишаються.
          </p>
        </div>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <input
          className="min-h-11 rounded-2xl border border-red-200 bg-card px-4 font-semibold dark:border-red-900"
          placeholder="RESET RELEASE DATA"
          value={confirmation}
          onChange={(e) => setConfirmation(e.target.value)}
        />
        <input
          className="min-h-11 rounded-2xl border border-red-200 bg-card px-4 font-semibold dark:border-red-900"
          placeholder="Destructive password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <button type="button" disabled={busy || confirmation !== "RESET RELEASE DATA" || !password} onClick={() => void reset()} className="rounded-2xl bg-red-600 px-5 py-3 font-black text-white disabled:cursor-not-allowed disabled:opacity-50">
          {busy ? "..." : "Скинути"}
        </button>
      </div>
      {message && <p className="mt-3 text-sm font-bold text-red-700 dark:text-red-200">{message}</p>}
    </div>
  );
}
