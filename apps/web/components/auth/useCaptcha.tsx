"use client";

import { useCallback, useState } from "react";
import { getPublicEnv } from "@/lib/env";
import { Turnstile } from "@/components/auth/Turnstile";

const { turnstileSiteKey } = getPublicEnv();

export const CAPTCHA_WAIT_MESSAGE = "Зачекай кілька секунд, поки Cloudflare перевірить браузер (віконце під формою), і натисни ще раз.";

// Shared Turnstile state for auth forms. `token` is single-use: call `consume()` after every
// GoTrue request that carried it so the widget issues a fresh one.
export function useCaptcha() {
  const required = Boolean(turnstileSiteKey);
  const [token, setToken] = useState("");
  const [resetKey, setResetKey] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);

  const consume = useCallback(() => {
    if (required) setResetKey((n) => n + 1);
  }, [required]);

  const widget = required ? (
    <div>
      <Turnstile
        siteKey={turnstileSiteKey}
        resetKey={resetKey}
        onToken={(t) => {
          setToken(t);
          if (t) setLoadError(null);
        }}
        onError={() =>
          setLoadError("Перевірка Cloudflare не завантажилась. Вимкни блокувальник реклами/VPN для цього сайту або онови сторінку.")
        }
      />
      {loadError && <p className="mt-1 text-center text-xs font-bold text-amber-600">{loadError}</p>}
    </div>
  ) : null;

  return { required, token: required ? token : undefined, ready: !required || Boolean(token), consume, widget };
}
