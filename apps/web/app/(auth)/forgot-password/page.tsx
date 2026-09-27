"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { createBrowserSupabase } from "@/lib/supabase/client";
import { getPublicEnv } from "@/lib/env";
import { authErrorMessage, authRedirectErrorMessage } from "@/lib/auth/errors";
import { CAPTCHA_WAIT_MESSAGE, useCaptcha } from "@/components/auth/useCaptcha";
import { CheckEmail } from "@/components/auth/CheckEmail";
import { useEmailEnabled } from "@/components/auth/useEmailEnabled";

function recoveryRedirect() {
  const origin = getPublicEnv().siteUrl || window.location.origin;
  return `${origin}/callback?type=recovery&next=${encodeURIComponent("/reset")}`;
}

function ForgotPasswordForm() {
  const searchParams = useSearchParams();
  const captcha = useCaptcha();
  const emailEnabled = useEmailEnabled();
  const [email, setEmail] = useState(searchParams.get("email") ?? "");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(() => authRedirectErrorMessage(searchParams));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError("Введи коректну пошту.");
      return;
    }
    if (!captcha.ready) {
      setError(CAPTCHA_WAIT_MESSAGE);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const supabase = createBrowserSupabase();
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: recoveryRedirect(),
        captchaToken: captcha.token
      });
      if (error) throw error;
      setSent(true);
    } catch (err) {
      setError(authErrorMessage(err, "Не вдалося надіслати лист."));
    } finally {
      captcha.consume();
      setBusy(false);
    }
  }

  if (emailEnabled === false) {
    return (
      <div className="grid gap-3 text-sm">
        <p>Відновлення пароля через пошту тимчасово недоступне.</p>
        <p>Увійди через Google або Discord, якщо акаунт привʼязаний, або напиши нам на support@nmt-arena.fun — допоможемо.</p>
        <Link className="arena-button" href="/login">Повернутися до входу</Link>
      </div>
    );
  }

  if (sent) {
    return <CheckEmail email={email.trim()} kind="recovery" redirectTo={recoveryRedirect()} onBack={() => setSent(false)} />;
  }

  return (
    <form noValidate className="grid gap-3" onSubmit={submit}>
      <h1 className="text-2xl font-black">Відновлення пароля</h1>
      <p className="text-sm text-slate-600 dark:text-arena-100/80">
        Введи пошту акаунта - надішлемо посилання для нового пароля. Якщо входиш через Google чи Discord, пароль не потрібен.
      </p>
      <input
        className="min-h-11 w-full rounded-2xl border border-arena-200 bg-white px-4 dark:border-arena-800 dark:bg-surface-input"
        type="email"
        placeholder="Пошта"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
        autoComplete="email"
      />
      {captcha.widget}
      {error && <p className="text-sm font-bold text-red-600 dark:text-red-400">{error}</p>}
      <button type="submit" className="arena-button" disabled={busy}>{busy ? "..." : "Надіслати лист"}</button>
      <Link href="/login" className="text-center text-sm font-semibold text-arena-600 hover:underline">Повернутися до входу</Link>
    </form>
  );
}

export default function ForgotPasswordPage() {
  return (
    <div className="mx-auto grid min-h-[60vh] max-w-md place-items-center px-4 py-12">
      <div className="arena-card w-full">
        <Suspense fallback={null}>
          <ForgotPasswordForm />
        </Suspense>
      </div>
    </div>
  );
}
