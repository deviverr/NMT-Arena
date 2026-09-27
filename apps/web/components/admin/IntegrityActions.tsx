"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
const inputClass = "rounded-2xl border border-line-strong bg-card px-3";

async function apiFetch(url: string, init: { method: string; json: unknown }) {
  const res = await fetch(url, { method: init.method, headers: { "content-type": "application/json" }, body: JSON.stringify(init.json) });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data;
}
const errorMessage = (err: unknown) => (err instanceof Error ? err.message : "Помилка");

function useAction() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function run(url: string, body: unknown, success: string) {
    setBusy(true);
    setMsg(null);
    try {
      await apiFetch(url, { method: "POST", json: body });
      setMsg({ ok: true, text: success });
      router.refresh();
    } catch (err) {
      setMsg({ ok: false, text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }
  return { busy, msg, run };
}

function Msg({ msg }: { msg: { ok: boolean; text: string } | null }) {
  if (!msg) return null;
  return (
    <p className={msg.ok ? "text-xs font-bold text-arena-700 dark:text-arena-200" : "text-xs font-bold text-red-600 dark:text-red-400"} role={msg.ok ? "status" : "alert"}>
      {msg.text}
    </p>
  );
}

const danger = "inline-flex min-h-9 items-center justify-center rounded-xl bg-red-600 px-3 py-1.5 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500";

export function ReviewButtons({ sessionId }: { sessionId: string }) {
  const { busy, msg, run } = useAction();
  return (
    <div className="flex flex-col items-start gap-1">
      <div className="flex gap-2">
        <button type="button" className="arena-button min-h-9 px-3 py-1.5 text-sm" disabled={busy} onClick={() => run(`/api/admin/review/${sessionId}`, { decision: "cleared" }, "Позначено як чисто")}>
          Чисто
        </button>
        <button
          type="button"
          className={danger}
          disabled={busy}
          onClick={() => {
            if (window.confirm("Підтвердити списування? XP за сесію буде знято, користувач отримає позначку на 7 днів.")) void run(`/api/admin/review/${sessionId}`, { decision: "cheating" }, "Списування підтверджено");
          }}
        >
          Списування
        </button>
      </div>
      <Msg msg={msg} />
    </div>
  );
}

export function UserAdminActions({ userId, shadowBanned, sanctions }: { userId: string; shadowBanned: boolean; sanctions: { id: string; label: string }[] }) {
  const { busy, msg, run } = useAction();
  const [days, setDays] = useState("30");
  const url = `/api/admin/users/${userId}`;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {shadowBanned ? (
          <button type="button" className="arena-button-secondary min-h-9 px-3 py-1.5 text-sm" disabled={busy} onClick={() => run(url, { action: "unshadow_ban" }, "Тіньовий бан знято")}>
            Зняти тіньовий бан
          </button>
        ) : (
          <button
            type="button"
            className={danger}
            disabled={busy}
            onClick={() => {
              const reason = window.prompt("Причина тіньового бану (для журналу):", "cheating");
              if (reason !== null) void run(url, { action: "shadow_ban", reason: reason.slice(0, 300) }, "Тіньовий бан застосовано");
            }}
          >
            Тіньовий бан
          </button>
        )}
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const n = Number(days);
            if (Number.isInteger(n) && n >= 1 && n <= 3650) void run(url, { action: "grant_supporter", days: n }, `Підтримувач +${n} дн.`);
          }}
        >
          <label className="sr-only" htmlFor={`days-${userId}`}>Днів підтримувача</label>
          <input id={`days-${userId}`} type="number" min={1} max={3650} value={days} onChange={(e) => setDays(e.target.value)} className={`${inputClass} min-h-9 w-24`} />
          <button type="submit" className="arena-button-secondary min-h-9 px-3 py-1.5 text-sm" disabled={busy}>
            💚 Видати днів
          </button>
        </form>
      </div>
      {sanctions.length > 0 && (
        <ul className="space-y-1">
          {sanctions.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-2 text-sm">
              <span>{s.label}</span>
              <button type="button" className="rounded-lg border border-line-strong px-2 py-0.5 text-xs font-bold hover:bg-arena-50 dark:hover:bg-arena-900" disabled={busy} onClick={() => run(url, { action: "revoke_sanction", sanction_id: s.id }, "Санкцію знято, XP-штраф повернуто")}>
                Зняти
              </button>
            </li>
          ))}
        </ul>
      )}
      <Msg msg={msg} />
    </div>
  );
}
