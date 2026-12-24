"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { PARENTAL_CONSENT_AGE, TERMS_VERSION, mayBeUnderConsentAge } from "@nmt-arena/shared";

const inputClass = "min-h-11 w-full rounded-2xl border border-line-strong bg-card px-4";

export function ConsentForm({ next = "/install", chooseUsername = false }: { next?: string; chooseUsername?: boolean }) {
  const currentYear = new Date().getFullYear();
  const [birthYear, setBirthYear] = useState("");
  const [username, setUsername] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [parental, setParental] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const maxYear = Math.min(2025, currentYear - 8);
  const year = Number(birthYear);
  const validYear = Number.isInteger(year) && year >= 1950 && year <= maxYear;
  // Conservative (same rule as the API): if the birthday may not have happened yet, treat as younger.
  const needsParent = validYear && mayBeUnderConsentAge(year);
  const validUsername = !chooseUsername || /^[A-Za-z0-9_]{3,32}$/.test(username);
  const canSubmit = validYear && validUsername && accepted && (!needsParent || parental) && !busy;

  const years = useMemo(() => Array.from({ length: maxYear - 1950 + 1 }, (_, i) => maxYear - i), [maxYear]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/profile/consent", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ terms_version: TERMS_VERSION, birth_year: year, parental_consent: needsParent ? parental : false, ...(chooseUsername ? { username } : {}) })
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? "Не вдалося зберегти згоду");
      }
      window.location.href = next;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Помилка");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      {chooseUsername && (
        <label className="block space-y-1">
          <span className="font-bold">Нік на Арені</span>
          <input
            className={inputClass}
            value={username}
            onChange={(e) => setUsername(e.target.value.trim())}
            minLength={3}
            maxLength={32}
            pattern="[A-Za-z0-9_]+"
            autoComplete="nickname"
            autoCapitalize="none"
            spellCheck={false}
            required
          />
          <span className="block text-sm text-subtle">Його бачать усі в рейтингу. Латинські літери, цифри та _, від 3 символів. Не пиши справжнє прізвище.</span>
        </label>
      )}

      <label className="block space-y-1">
        <span className="font-bold">Рік народження</span>
        <select className={inputClass} value={birthYear} onChange={(e) => setBirthYear(e.target.value)} required>
          <option value="">— обери рік —</option>
          {years.map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
        <span className="block text-sm text-subtle">Потрібен лише щоб перевірити, чи потрібна згода батьків. Не показується в профілі.</span>
      </label>

      <label className="flex items-start gap-3">
        <input type="checkbox" className="mt-1 size-5 shrink-0 accent-arena-500" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} required />
        <span>
          Я прочитав(-ла) і приймаю{" "}
          <Link href="/terms" target="_blank" className="font-bold underline">Умови використання</Link>{" "}
          та{" "}
          <Link href="/privacy-policy" target="_blank" className="font-bold underline">Політику конфіденційності</Link>
          , зокрема <Link href="/fair-play" target="_blank" className="font-bold underline">правила чесної гри</Link>.
        </span>
      </label>

      {needsParent && (
        <div className="rounded-3xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-950">
          <p className="text-sm font-semibold text-amber-900 dark:text-amber-100">
            Якщо тобі ще немає або цього року виповнюється {PARENTAL_CONSENT_AGE} років, потрібна згода одного з батьків або опікуна. Покажи їм Умови та Політику конфіденційності.
          </p>
          <label className="mt-3 flex items-start gap-3">
            <input type="checkbox" className="mt-1 size-5 shrink-0 accent-arena-500" checked={parental} onChange={(e) => setParental(e.target.checked)} required />
            <span className="font-bold">Мої батьки/опікуни погодились, щоб я користувався(-лась) NMT Arena</span>
          </label>
        </div>
      )}

      {error && <p className="text-sm font-bold text-red-600 dark:text-red-400" role="alert">{error}</p>}
      <button type="submit" className="arena-button w-full sm:w-auto" disabled={!canSubmit}>
        {busy ? "Зберігаємо..." : "Продовжити"}
      </button>
    </form>
  );
}
