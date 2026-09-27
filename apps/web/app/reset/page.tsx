"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import { checkPassword, passwordRequirementLabels } from "@nmt-arena/shared";
import { createBrowserSupabase } from "@/lib/supabase/client";
import { authErrorMessage } from "@/lib/auth/errors";

// Reached from the password-reset email link via /callback, which verifies the link and
// stores the recovery session in cookies, so updateUser({ password }) sets the new password.
export default function ResetPage() {
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [hasSession, setHasSession] = useState<boolean | null>(null);

  useEffect(() => {
    void createBrowserSupabase()
      .auth.getUser()
      .then(({ data }) => setHasSession(Boolean(data.user)))
      .catch(() => setHasSession(false));
  }, []);
  const passwordChecks = checkPassword(password);
  const passwordValid = Object.values(passwordChecks).every(Boolean);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!passwordValid) {
      setError("Пароль має містити велику й малу літери, цифру та символ (мін. 8).");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const supabase = createBrowserSupabase();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setDone(true);
    } catch (err) {
      setError(authErrorMessage(err, "Не вдалося оновити пароль."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto grid min-h-[60vh] max-w-md place-items-center px-4 py-12">
      <div className="arena-card w-full">
        <h1 className="text-2xl font-black">Новий пароль</h1>
        {done ? (
          <div className="mt-4">
            <p className="font-semibold text-arena-600">Пароль оновлено - ти вже в акаунті.</p>
            <Link className="arena-button mt-4" href="/profile/me">До профілю</Link>
          </div>
        ) : hasSession === false ? (
          <div className="mt-4 grid gap-3">
            <p className="text-slate-600 dark:text-arena-100/80">Посилання для зміни пароля застаріло або вже використане. Запроси новий лист.</p>
            <Link className="arena-button" href="/forgot-password">Надіслати новий лист</Link>
          </div>
        ) : (
          <form className="mt-4 grid gap-3" onSubmit={submit}>
            <div className="relative">
              <input className="min-h-11 w-full rounded-2xl border border-arena-200 bg-white px-4 pr-12 dark:border-arena-800 dark:bg-surface-input" type={show ? "text" : "password"} placeholder="Новий пароль (мін. 8)" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoComplete="new-password" />
              <button type="button" aria-label="Показати пароль" onClick={() => setShow((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-arena-600">
                {show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
              </button>
            </div>
            <ul className="grid grid-cols-1 gap-1 text-xs sm:grid-cols-2">
              {passwordRequirementLabels.map(({ key, label }) => {
                const met = passwordChecks[key];
                return (
                  <li key={key} className={met ? "flex items-center gap-1.5 font-semibold text-arena-600" : "flex items-center gap-1.5 text-slate-400"}>
                    <span aria-hidden>{met ? "✓" : "○"}</span>{label}
                  </li>
                );
              })}
            </ul>
            {error && <p className="text-sm font-bold text-red-600 dark:text-red-400">{error}</p>}
            <button type="submit" className="arena-button" disabled={busy || !passwordValid}>{busy ? "..." : "Зберегти пароль"}</button>
          </form>
        )}
      </div>
    </div>
  );
}
