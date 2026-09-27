"use client";

import { useEffect, useRef } from "react";

// Minimal Cloudflare Turnstile widget. Loads the script once, renders explicitly,
// and reports the token via onToken. Calls onToken("") on expiry/error so the form
// can ask for a re-solve. onError fires when the script or challenge fails to load
// (ad-blockers, flaky network) so the form can explain instead of silently waiting.
// No-ops (renders nothing) without a site key.
declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string;
      reset: (id?: string) => void;
      remove: (id?: string) => void;
    };
  }
}

const SCRIPT_ID = "cf-turnstile-script";

// Turnstile tokens are single-use: GoTrue consumes the token even when sign-in fails, so the
// parent bumps `resetKey` after each auth attempt to get a fresh token.
export function Turnstile({
  siteKey,
  onToken,
  onError,
  resetKey = 0
}: {
  siteKey: string;
  onToken: (token: string) => void;
  onError?: (reason: string) => void;
  resetKey?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const onTokenRef = useRef(onToken);
  const onErrorRef = useRef(onError);
  onTokenRef.current = onToken;
  onErrorRef.current = onError;

  useEffect(() => {
    if (resetKey === 0 || !widgetId.current || !window.turnstile) return;
    onTokenRef.current("");
    window.turnstile.reset(widgetId.current);
  }, [resetKey]);

  useEffect(() => {
    if (!siteKey) return;
    let cancelled = false;
    let poll: ReturnType<typeof setInterval> | undefined;

    function render() {
      if (cancelled || !ref.current || !window.turnstile || widgetId.current) return;
      widgetId.current = window.turnstile.render(ref.current, {
        sitekey: siteKey,
        language: "uk",
        callback: (token: string) => onTokenRef.current(token),
        "expired-callback": () => onTokenRef.current(""),
        "timeout-callback": () => onTokenRef.current(""),
        "error-callback": (code?: string) => {
          onTokenRef.current("");
          onErrorRef.current?.(String(code ?? "error"));
        },
        theme: "auto"
      });
    }

    if (window.turnstile) {
      render();
    } else {
      let script = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
      if (!script) {
        script = document.createElement("script");
        script.id = SCRIPT_ID;
        script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
        script.async = true;
        document.head.appendChild(script);
      }
      script.addEventListener("error", () => onErrorRef.current?.("script"));
      // Poll instead of relying on onload: another widget instance may have added the tag.
      poll = setInterval(() => {
        if (window.turnstile) {
          clearInterval(poll);
          render();
        }
      }, 150);
    }

    return () => {
      cancelled = true;
      if (poll) clearInterval(poll);
      if (widgetId.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetId.current);
        } catch {
          // widget already gone
        }
      }
      widgetId.current = null;
    };
  }, [siteKey]);

  if (!siteKey) return null;
  return <div ref={ref} className="mt-2 flex min-h-[65px] justify-center" />;
}
