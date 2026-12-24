"use client";

import { useEffect, useState } from "react";
import { useEmailEnabled } from "@/components/auth/useEmailEnabled";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Chrome, Eye, EyeOff, MessageCircle } from "lucide-react";
import { ukrainianRegions, validatePassword, checkPassword, passwordRequirementLabels } from "@nmt-arena/shared";
import { createBrowserSupabase } from "@/lib/supabase/client";
import { getPublicEnv } from "@/lib/env";
import { CAPTCHA_WAIT_MESSAGE, useCaptcha } from "@/components/auth/useCaptcha";
import { CheckEmail } from "@/components/auth/CheckEmail";
import { authErrorMessage, authRedirectErrorMessage, isEmailNotConfirmed } from "@/lib/auth/errors";
import { safeNextPath } from "@/lib/redirect";

const { siteUrl } = getPublicEnv();

// Prefer the configured canonical origin so OAuth/reset links never bake in a stray host
// (e.g. 0.0.0.0). Falls back to the browser origin when no site URL is configured.
function publicOrigin() {
  return siteUrl || window.location.origin;
}

export const dynamic = "force-dynamic";

export default function LoginPage() {
  const emailEnabled = useEmailEnabled();
  const searchParams = useSearchParams();
  const source = searchParams.get("source") === "extension" ? "extension" : "web";
  const requestedNext = searchParams.get("next");
  const nextQuery = requestedNext ? `&next=${encodeURIComponent(safeNextPath(requestedNext))}` : "";
  const errorParam = searchParams.get("error");
  const initialError =
    errorParam === "auth"
      ? "Увійдіть, щоб відкрити профіль."
      : errorParam === "profile"
        ? "Не вдалося підготувати профіль. Увійдіть ще раз."
        : errorParam === "session"
          ? "Сесію не підтверджено. Увійдіть ще раз."
          : authRedirectErrorMessage(searchParams);
  const [mode, setMode] = useState<"signin" | "signup">(searchParams.get("mode") === "signup" ? "signup" : "signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [region, setRegion] = useState("");
  const [school, setSchool] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [usernameStatus, setUsernameStatus] = useState<"idle" | "checking" | "free" | "taken" | "invalid">("idle");
  const captcha = useCaptcha();
  const [checkEmail, setCheckEmail] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function oauthLogin(provider: "google" | "discord") {
    const supabase = createBrowserSupabase();
    const redirectTo = `${publicOrigin()}/callback?source=${source}${nextQuery}`;
    await supabase.auth.signInWithOAuth({ provider, options: { redirectTo } });
  }

  useEffect(() => {
    const provider = searchParams.get("provider");
    if (provider === "google" || provider === "discord") void oauthLogin(provider);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced username availability check (signup only).
  useEffect(() => {
    if (mode !== "signup" || !username) { setUsernameStatus("idle"); return; }
    if (!/^[A-Za-z0-9_]{3,32}$/.test(username)) { setUsernameStatus("invalid"); return; }
    setUsernameStatus("checking");
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/auth/username-available?u=${encodeURIComponent(username)}`);
        const data = (await res.json()) as { available?: boolean };
        setUsernameStatus(data.available ? "free" : "taken");
      } catch {
        setUsernameStatus("idle");
      }
    }, 400);
    return () => clearTimeout(t);
  }, [username, mode]);

  const callbackUrl = () => `${publicOrigin()}/callback?source=${source}${nextQuery}`;

  // Returns a Ukrainian error for the first missing field, or null when the form can be sent.
  function validate(): string | null {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return "Введи коректну пошту.";
    if (!password) return "Введи пароль.";
    if (mode === "signup") {
      if (!validatePassword(password).ok) return "Пароль має містити велику й малу літери, цифру та символ (мін. 8).";
      if (!/^[A-Za-z0-9_]{3,32}$/.test(username)) return "Нікнейм: 3-32 символи, лише латинські літери, цифри та _.";
      if (usernameStatus === "taken") return "Цей нікнейм уже зайнятий - обери інший.";
      if (!acceptedTerms) return "Постав галочку згоди з Умовами та Політикою конфіденційності.";
    }
    if (!captcha.ready) return CAPTCHA_WAIT_MESSAGE;
    return null;
  }

  async function submit() {
    const invalid = validate();
    if (invalid) {
      setError(invalid);
      setNotice(null);
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    let sentCaptcha = false;
    try {
      const supabase = createBrowserSupabase();
      if (mode === "signup") {
        sentCaptcha = true;
        const result = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            captchaToken: captcha.token,
            emailRedirectTo: callbackUrl(),
            data: { username, display_name: displayName || username, region: region || null, school: school || null }
          }
        });
        if (result.error) throw result.error;
        // With email confirmation on, GoTrue answers an existing address with an obfuscated
        // user without identities (no email is sent). Say so and switch to sign-in.
        if (result.data.user && (result.data.user.identities?.length ?? 0) === 0) {
          setMode("signin");
          setError(authErrorMessage({ code: "user_already_exists" }));
          return;
        }
        if (!result.data.session) {
          setCheckEmail(true);
          return;
        }
        // Eagerly create the profile using the fresh access token (same as signin below).
        if (result.data.session.access_token) {
          await fetch("/api/auth/ensure-profile", {
            method: "POST",
            headers: { authorization: `Bearer ${result.data.session.access_token}`, "content-type": "application/json" }
          }).catch(() => undefined);
        }
      } else {
        sentCaptcha = true;
        const result = await supabase.auth.signInWithPassword({ email: email.trim(), password, options: { captchaToken: captcha.token } });
        if (result.error) throw result.error;
        // Eagerly create the profile client-side using the fresh access token so the
        // server-side callback always finds a profile even if its cookie-read is delayed.
        if (result.data.session?.access_token) {
          await fetch("/api/auth/ensure-profile", {
            method: "POST",
            headers: { authorization: `Bearer ${result.data.session.access_token}`, "content-type": "application/json" }
          }).catch(() => undefined);
        }
      }
      const { data: confirmed } = await supabase.auth.getSession();
      if (!confirmed.session) throw new Error("Сесію не збережено у браузері. Спробуйте ще раз.");
      window.location.href = `/callback?source=${source}${nextQuery}`;
    } catch (err) {
      if (isEmailNotConfirmed(err)) {
        setCheckEmail(true);
        return;
      }
      setError(authErrorMessage(err, mode === "signup" ? "Не вдалося створити акаунт." : "Не вдалося увійти."));
    } finally {
      if (sentCaptcha) captcha.consume();
      setBusy(false);
    }
  }

  const inputClass = "min-h-11 w-full rounded-2xl border border-arena-200 bg-white px-4 dark:border-arena-800 dark:bg-surface-input";
  const passwordChecks = checkPassword(password);

  if (checkEmail) {
    return (
      <div className="mx-auto grid min-h-[70vh] max-w-xl px-4 py-12 sm:px-6 lg:items-center">
        <div className="arena-card w-full">
          <CheckEmail email={email.trim()} kind="signup" redirectTo={callbackUrl()} onBack={() => { setCheckEmail(false); setMode("signin"); setError(null); }} />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto grid min-h-[70vh] max-w-xl px-4 py-12 sm:px-6 lg:items-center">
      <div className="arena-card w-full">
        <div className="text-center">
          <div className="mx-auto grid size-16 place-items-center overflow-hidden rounded-3xl bg-arena-50 ring-1 ring-arena-100 dark:bg-surface-card dark:ring-arena-800">
            <img src="/favicon-96x96.png" alt="" className="size-14 object-contain" />
          </div>
          <h2 className="mt-5 text-3xl font-black">НМТ Арена</h2>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-1 rounded-2xl bg-arena-50 p-1 dark:bg-arena-950">
          {(["signin", "signup"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => { setMode(m); setError(null); setNotice(null); }}
              className={`rounded-xl py-2 font-bold transition ${mode === m ? "bg-white text-arena-700 shadow-sm dark:bg-surface-card dark:text-arena-100" : "text-slate-500"}`}
            >
              {m === "signin" ? "Вхід" : "Реєстрація"}
            </button>
          ))}
        </div>

        <form noValidate className="mt-5 grid gap-3" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <input className={inputClass} type="email" placeholder="Пошта" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />

          <div className="relative">
            <input className={`${inputClass} pr-12`} type={showPassword ? "text" : "password"} placeholder="Пароль (мін. 8)" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoComplete={mode === "signup" ? "new-password" : "current-password"} />
            <button type="button" aria-label="Показати пароль" onClick={() => setShowPassword((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-arena-600">
              {showPassword ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
            </button>
          </div>

          {mode === "signup" && (
            <ul className="grid grid-cols-1 gap-1 text-xs sm:grid-cols-2">
              {passwordRequirementLabels.map(({ key, label }) => {
                const met = passwordChecks[key];
                return (
                  <li key={key} className={met ? "flex items-center gap-1.5 font-semibold text-arena-600" : "flex items-center gap-1.5 text-slate-400"}>
                    <span aria-hidden>{met ? "✓" : "✋"}</span>{label}
                  </li>
                );
              })}
            </ul>
          )}

          {mode === "signup" && (
            <>
              <div>
                <input className={inputClass} placeholder="Нікнейм (@username)" value={username} onChange={(e) => setUsername(e.target.value)} minLength={3} maxLength={32} required />
                {usernameStatus === "checking" && <p className="mt-1 text-xs text-slate-400">Перевіряємо...</p>}
                {usernameStatus === "free" && <p className="mt-1 text-xs font-bold text-arena-600">Нікнейм вільний ✓</p>}
                {usernameStatus === "taken" && <p className="mt-1 text-xs font-bold text-red-500">Нікнейм зайнятий</p>}
                {usernameStatus === "invalid" && <p className="mt-1 text-xs text-red-500">3-32 символи: латинські літери, цифри, _</p>}
              </div>
              <input className={inputClass} placeholder="Ім'я для профілю" value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={60} />
              <select className={inputClass} value={region} onChange={(e) => setRegion(e.target.value)}>
                <option value="">Регіон (необовʼязково)</option>
                {ukrainianRegions.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
              <input className={inputClass} placeholder="Школа (необов'язково)" value={school} onChange={(e) => setSchool(e.target.value)} maxLength={120} />

              <div className="rounded-2xl border border-arena-200 p-3 dark:border-arena-800">
                <div
                  className="h-24 overflow-y-auto rounded-xl bg-arena-50 p-3 text-xs text-slate-600 dark:bg-arena-950 dark:text-arena-100/80"
                >
                  <p className="font-bold">Умови використання (стисло)</p>
                  <p className="mt-1">НМТ Арена - ігровий сервіс для підготовки до НМТ. XP і ранги відображають ваш прогрес. Гривеньки - ігрова валюта лише для косметики, без реальної грошової вартості. Заборонено накручування результатів і шахрайство. Косметику можна придбати за гривеньки або реальні гроші; покупки неповнолітніми - за згодою батьків. Повний текст - на сторінці <Link href="/terms" className="underline" target="_blank">Умови</Link> та <Link href="/privacy-policy" className="underline" target="_blank">Конфіденційність</Link>.</p>
                </div>
                <label className="mt-2 flex items-start gap-2 text-sm">
                  <input type="checkbox" checked={acceptedTerms} onChange={(e) => setAcceptedTerms(e.target.checked)} className="mt-1" />
                  <span>Я погоджуюсь з <Link href="/terms" className="underline" target="_blank">Умовами</Link> та <Link href="/privacy-policy" className="underline" target="_blank">Політикою конфіденційності</Link>. Вік і (за потреби) згоду батьків підтвердиш на наступному кроці.</span>
                </label>
              </div>
            </>
          )}

          {captcha.widget}

          {error && <p className="text-sm font-bold text-red-600 dark:text-red-400">{error}</p>}
          {notice && <p className="text-sm font-bold text-arena-600">{notice}</p>}

          <button type="submit" className="arena-button" disabled={busy}>
            {busy ? "..." : mode === "signin" ? "Увійти" : "Створити акаунт"}
          </button>
          {mode === "signin" && emailEnabled && (
            <Link href={`/forgot-password${email ? `?email=${encodeURIComponent(email.trim())}` : ""}`} className="text-center text-sm font-semibold text-arena-600 hover:underline">Забули пароль?</Link>
          )}
        </form>

        <div className="my-5 flex items-center gap-3 text-sm text-slate-400">
          <span className="h-px flex-1 bg-arena-100 dark:bg-arena-900" />або<span className="h-px flex-1 bg-arena-100 dark:bg-arena-900" />
        </div>

        <div className="grid gap-3">
          <button type="button" className="arena-button" onClick={() => void oauthLogin("google")}><Chrome className="size-5" aria-hidden />Увійти через Google</button>
          <button type="button" className="arena-button-secondary" onClick={() => void oauthLogin("discord")}><MessageCircle className="size-5" aria-hidden />Увійти через Discord</button>
        </div>
      </div>
    </div>
  );
}
