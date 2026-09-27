"use client";

import { useEffect, useState } from "react";
import { MailCheck } from "lucide-react";
import { createBrowserSupabase } from "@/lib/supabase/client";
import { authErrorMessage } from "@/lib/auth/errors";
import { CAPTCHA_WAIT_MESSAGE, useCaptcha } from "@/components/auth/useCaptcha";

const RESEND_COOLDOWN_SECONDS = 60;

// "Перевір пошту" screen after signup (or a sign-in with an unconfirmed email).
// kind="signup" can resend the confirmation letter; kind="recovery" re-sends the reset letter.
export function CheckEmail({
  email,
  kind,
  redirectTo,
  onBack
}: {
  email: string;
  kind: "signup" | "recovery";
  redirectTo: string;
  onBack?: () => void;
}) {
  const captcha = useCaptcha();
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN_SECONDS);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function resend() {
    if (!captcha.ready) {
      setError(CAPTCHA_WAIT_MESSAGE);
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const supabase = createBrowserSupabase();
      const { error } =
        kind === "signup"
          ? await supabase.auth.resend({ type: "signup", email, options: { emailRedirectTo: redirectTo, captchaToken: captcha.token } })
          : await supabase.auth.resetPasswordForEmail(email, { redirectTo, captchaToken: captcha.token });
      if (error) throw error;
      setNotice("Лист надіслано ще раз.");
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (err) {
      setError(authErrorMessage(err, "Не вдалося надіслати лист."));
    } finally {
      captcha.consume();
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4 text-center">
      <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-arena-50 text-arena-600 dark:bg-arena-950">
        <MailCheck className="size-7" aria-hidden />
      </div>
      <h2 className="text-2xl font-black">Перевір пошту</h2>
      <p className="text-slate-600 dark:text-arena-100/80">
        {kind === "signup" ? "Ми надіслали лист для підтвердження акаунта на " : "Якщо акаунт існує, ми надіслали лист для зміни пароля на "}
        <b className="break-all">{email}</b>. Відкрий посилання з листа - можна на будь-якому пристрої.
      </p>
      <p className="text-sm text-slate-500">Лист не прийшов за пару хвилин? Перевір папки «Спам» і «Промоакції».</p>

      {captcha.widget}
      {error && <p className="text-sm font-bold text-red-600 dark:text-red-400">{error}</p>}
      {notice && <p className="text-sm font-bold text-arena-600">{notice}</p>}

      <button type="button" className="arena-button-secondary" onClick={() => void resend()} disabled={busy || cooldown > 0}>
        {busy ? "..." : cooldown > 0 ? `Надіслати ще раз (${cooldown} с)` : "Надіслати лист ще раз"}
      </button>
      {onBack && (
        <button type="button" className="text-sm font-semibold text-arena-600 hover:underline" onClick={onBack}>
          Змінити пошту / повернутися до входу
        </button>
      )}
    </div>
  );
}
