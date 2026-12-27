"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { capture, ANALYTICS_ENABLED } from "@/lib/analytics";
import { readConsent, saveConsent, type Consent } from "@/lib/consent";

const ASK =
  ANALYTICS_ENABLED ||
  Boolean(process.env.NEXT_PUBLIC_GA_ID || process.env.NEXT_PUBLIC_GOOGLE_ADS_ID || process.env.NEXT_PUBLIC_ADSENSE_CLIENT);

// Captures a pageview on every route change, but only once consent is granted.
function usePageviews(enabled: boolean) {
  const pathname = usePathname();
  useEffect(() => {
    if (!enabled || !ANALYTICS_ENABLED) return;
    void capture("$pageview", { properties: { $current_url: window.location.href, path: pathname } });
  }, [enabled, pathname]);
}

export function ConsentBanner() {
  const [consent, setConsent] = useState<Consent | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const saved = readConsent();
    setConsent(saved);
    setMounted(true);
    // Restore Google consent on page load if the user already accepted previously.
    if (saved === "accepted") updateGoogleConsent(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  usePageviews(consent === "accepted");

  function updateGoogleConsent(granted: boolean) {
    const state = granted ? "granted" : "denied";
    const w = window as unknown as { gtag?: (...args: unknown[]) => void };
    if (typeof w.gtag === "function") {
      w.gtag("consent", "update", {
        ad_storage: state,
        analytics_storage: state,
        ad_user_data: state,
        // Most visitors are minors: never personalized, whatever the answer.
        ad_personalization: "denied",
      });
    }
  }

  function decide(value: Consent) {
    saveConsent(value);
    updateGoogleConsent(value === "accepted");
    setConsent(value);
  }

  // Nothing to ask if neither analytics nor Google ads are configured, or a choice was already made.
  if (!mounted || !ASK || consent !== null) return null;

  return (
    <div role="region" aria-label="Згода на аналітику й рекламу" className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-2xl rounded-3xl border border-line bg-elevated p-4 text-fg shadow-xl authed:bottom-[calc(var(--bottombar-h)+env(safe-area-inset-bottom)+0.75rem)] lg:authed:bottom-3 lg:authed:left-[calc(var(--sidebar-w)+0.75rem)]">
      <p className="text-sm font-semibold text-muted">
        Якщо приймеш, ми ввімкнемо аналітику й рекламу Google на деяких сторінках — вона допомагає оплачувати сервер. Реклама завжди неперсоналізована. Рекламу за гривеньки ти вмикаєш сам, згода на неї не впливає.
        Деталі - у <a className="underline" href="/privacy-policy">Політиці конфіденційності</a>.
      </p>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={() => decide("accepted")}
          className="min-h-11 rounded-2xl bg-arena-500 px-4 text-sm font-bold text-white transition hover:bg-arena-600"
        >
          Прийняти
        </button>
        <button
          type="button"
          onClick={() => decide("rejected")}
          className="min-h-11 rounded-2xl border border-line-strong px-4 text-sm font-bold text-fg transition hover:bg-inset"
        >
          Лише необхідне
        </button>
      </div>
    </div>
  );
}
