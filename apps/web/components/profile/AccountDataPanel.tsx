"use client";

import { useState } from "react";
import { Download, ShieldCheck, Trash2 } from "lucide-react";

type Props = { username: string; showSocials: boolean; fairPlay: boolean };

async function patchProfile(body: Record<string, unknown>) {
  const res = await fetch("/api/profile", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error ?? "Не вдалося зберегти");
  }
}

export function AccountDataPanel({ username, showSocials, fairPlay }: Props) {
  const [socials, setSocials] = useState(showSocials);
  const [fair, setFair] = useState(fairPlay);
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function toggle(field: "show_socials" | "fair_play_enabled", next: boolean) {
    const set = field === "show_socials" ? setSocials : setFair;
    set(next);
    setMessage(null);
    try {
      await patchProfile({ [field]: next });
      setMessage("Збережено");
    } catch (err) {
      set(!next);
      setMessage(err instanceof Error ? err.message : "Помилка");
    }
  }

  async function deleteAccount() {
    if (confirm.trim().toLowerCase() !== username.toLowerCase()) return;
    if (!window.confirm("Видалити акаунт назавжди? Це не можна скасувати.")) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/profile", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ confirm })
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? "Не вдалося видалити акаунт");
      }
      window.location.href = "/";
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Помилка");
      setBusy(false);
    }
  }

  return (
    <section className="arena-card space-y-5">
      <div>
        <ShieldCheck className="size-7 text-accent" aria-hidden />
        <h2 className="mt-3 text-2xl font-black">Мої дані</h2>
        <p className="mt-1 text-muted">Приватність, експорт і видалення акаунта.</p>
      </div>

      <label className="flex cursor-pointer items-center justify-between gap-4 rounded-2xl bg-arena-50 p-3 dark:bg-arena-950">
        <span className="font-bold">Показувати соцмережі в профілі</span>
        <input type="checkbox" className="size-5 accent-arena-600" checked={socials} onChange={(e) => void toggle("show_socials", e.target.checked)} />
      </label>
      <label className="flex cursor-pointer items-center justify-between gap-4 rounded-2xl bg-arena-50 p-3 dark:bg-arena-950">
        <span>
          <span className="block font-bold">Режим чесної гри в розширенні</span>
          <span className="block text-sm text-subtle">Розширення перевіряє, чи відкриті вкладки ШІ-сервісів під час тесту (лише адреси, без вмісту).</span>
        </span>
        <input type="checkbox" className="size-5 shrink-0 accent-arena-600" checked={fair} onChange={(e) => void toggle("fair_play_enabled", e.target.checked)} />
      </label>

      <a href="/api/profile/export" className="arena-button-secondary inline-flex items-center gap-2">
        <Download className="size-4" aria-hidden /> Завантажити мої дані (JSON)
      </a>

      <div className="rounded-3xl border border-red-200 p-4 dark:border-red-900">
        <h3 className="flex items-center gap-2 font-black text-red-700 dark:text-red-300"><Trash2 className="size-5" aria-hidden /> Видалити акаунт</h3>
        <p className="mt-1 text-sm text-muted">
          Профіль, результати, бейджі, гривеньки та покупки буде видалено назавжди. Введи свій нікнейм <b>@{username}</b>, щоб підтвердити.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <input
            className="min-h-11 flex-1 rounded-2xl border border-line-strong bg-card px-4"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder={username}
            aria-label="Нікнейм для підтвердження"
          />
          <button
            type="button"
            className="rounded-2xl bg-red-600 px-4 font-black text-white disabled:opacity-50"
            disabled={busy || confirm.trim().toLowerCase() !== username.toLowerCase()}
            onClick={() => void deleteAccount()}
          >
            Видалити
          </button>
        </div>
      </div>

      {message && <p className="text-sm font-bold text-arena-700 dark:text-arena-100" role="status">{message}</p>}
    </section>
  );
}
