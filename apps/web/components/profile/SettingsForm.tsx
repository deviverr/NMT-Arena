"use client";

import { useState } from "react";
import { Bell, CheckCircle2 } from "lucide-react";

export function SettingsForm({ emailNotifications }: { emailNotifications: boolean }) {
  const [enabled, setEnabled] = useState(emailNotifications);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function save(next: boolean) {
    setEnabled(next);
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email_notifications: next })
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Не вдалося зберегти");
      setMessage("Збережено");
      window.dispatchEvent(new Event("nmt-arena:summary-refresh"));
    } catch (err) {
      setEnabled(!next);
      setMessage(err instanceof Error ? err.message : "Помилка");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="arena-card">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-arena-50 text-arena-700 dark:bg-arena-950 dark:text-arena-100">
          <Bell className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-2xl font-black">Сповіщення</h2>
          <p className="mt-1 text-muted">Нагадування про стріки, групи та важливі події акаунта.</p>
        </div>
      </div>

      <label className="mt-5 flex cursor-pointer items-center justify-between gap-4 rounded-2xl bg-arena-50 p-3 dark:bg-arena-950">
        <span className="font-bold">Email-сповіщення</span>
        <input
          type="checkbox"
          className="size-5 accent-arena-600"
          checked={enabled}
          disabled={busy}
          onChange={(event) => void save(event.target.checked)}
        />
      </label>

      {message && (
        <p className="mt-3 flex items-center gap-1.5 text-sm font-bold text-arena-700 dark:text-arena-100">
          <CheckCircle2 className="size-4" aria-hidden />
          {message}
        </p>
      )}
    </div>
  );
}
