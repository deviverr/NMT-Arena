"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createBrowserSupabase } from "@/lib/supabase/client";
import { authErrorMessage, authRedirectErrorMessage } from "@/lib/auth/errors";
import { safeNextPath } from "@/lib/redirect";

// Landing for implicit-flow auth links (#access_token=...&refresh_token=...&type=...), which the
// server-side /callback cannot see. Stores the session in cookies and hands back to /callback
// (profile creation + consent gate). Also shows errors GoTrue puts in the fragment.
export default function ConfirmPage() {
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const query = new URLSearchParams(window.location.search);
    const redirectError = authRedirectErrorMessage(hash) ?? authRedirectErrorMessage(query);
    if (redirectError) {
      setError(redirectError);
      return;
    }
    const accessToken = hash.get("access_token");
    const refreshToken = hash.get("refresh_token");
    if (!accessToken || !refreshToken) {
      window.location.replace("/login?error=session");
      return;
    }
    const next = hash.get("type") === "recovery" ? "/reset" : query.get("next") ? safeNextPath(query.get("next")) : null;
    void (async () => {
      const supabase = createBrowserSupabase();
      const { error } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
      if (error) {
        setError(authErrorMessage(error, "Посилання недійсне або застаріло."));
        return;
      }
      // Drop tokens from history before navigating.
      window.history.replaceState(null, "", window.location.pathname);
      window.location.replace(next ? `/callback?next=${encodeURIComponent(next)}` : "/callback");
    })();
  }, []);

  return (
    <div className="mx-auto grid min-h-[60vh] max-w-md place-items-center px-4 py-12">
      <div className="arena-card w-full text-center">
        {error ? (
          <>
            <h1 className="text-2xl font-black">Не вдалося підтвердити</h1>
            <p className="mt-3 text-slate-600 dark:text-arena-100/80">{error}</p>
            <div className="mt-5 grid gap-2">
              <Link className="arena-button" href="/login">До входу</Link>
              <Link className="text-sm font-semibold text-arena-600 hover:underline" href="/forgot-password">Відновити пароль</Link>
            </div>
          </>
        ) : (
          <p className="font-semibold text-slate-600 dark:text-arena-100/80">Підтверджуємо вхід...</p>
        )}
      </div>
    </div>
  );
}
