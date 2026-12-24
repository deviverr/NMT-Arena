"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// Google H5 Games Ad Placement API (adsbygoogle.js + adBreak/adConfig).
// https://developers.google.com/ad-placement/apis

type BreakDoneInfo = { breakType: string; breakName: string; breakFormat: string; breakStatus: string };
type AdBreakParams = {
  type: "reward" | "start" | "pause" | "next" | "browse" | "preroll";
  name: string;
  beforeAd?: () => void;
  afterAd?: () => void;
  beforeReward?: (showAdFn: () => void) => void;
  adDismissed?: () => void;
  adViewed?: () => void;
  adBreakDone?: (info: BreakDoneInfo) => void;
};
type AdConfigParams = { preloadAdBreaks?: "on" | "auto"; sound?: "on" | "off"; onReady?: () => void };

declare global {
  interface Window {
    adsbygoogle?: unknown[] & { requestNonPersonalizedAds?: number; pauseAdRequests?: number };
    adBreak?: (params: AdBreakParams) => void;
    adConfig?: (params: AdConfigParams) => void;
  }
}

const SCRIPT_ID = "nmt-adsense-h5";

let readyPromise: Promise<void> | null = null;

/**
 * Loads adsbygoogle.js once. Ads are ALWAYS non-personalized and tagged as under the age of
 * consent (most players are minors) — see the privacy policy; the analytics consent banner
 * does not unlock ad personalization.
 */
function loadAdPlacement(client: string, testMode: boolean): Promise<void> {
  if (readyPromise) return readyPromise;
  readyPromise = new Promise<void>((resolve, reject) => {
    const w = window;
    w.adsbygoogle = w.adsbygoogle || ([] as unknown as NonNullable<Window["adsbygoogle"]>);
    w.adsbygoogle.requestNonPersonalizedAds = 1;
    w.adBreak = w.adConfig = function (o: unknown) {
      w.adsbygoogle!.push(o);
    };
    if (!document.getElementById(SCRIPT_ID)) {
      const s = document.createElement("script");
      s.id = SCRIPT_ID;
      s.async = true;
      s.crossOrigin = "anonymous";
      s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
      s.setAttribute("data-ad-client", client);
      s.setAttribute("data-ad-frequency-hint", "30s");
      s.setAttribute("data-tag-for-age-treatment", "1");
      if (testMode) s.setAttribute("data-adbreak-test", "on");
      s.onerror = () => {
        readyPromise = null;
        reject(new Error("adsbygoogle failed to load"));
      };
      document.head.appendChild(s);
    }
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve();
      }
    }, 8000);
    w.adConfig({
      preloadAdBreaks: "on",
      sound: "on",
      onReady: () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve();
      }
    });
  });
  return readyPromise;
}

export type RewardedAdStatus = "idle" | "loading" | "available" | "unavailable" | "blocked" | "showing" | "viewed" | "dismissed";

/**
 * Probes for a preloaded rewarded ad. `available` only once beforeReward() fired, so the UI
 * can render the button only when an ad can really be shown.
 */
export function useRewardedAd({
  client,
  testMode,
  enabled,
  onViewed,
  onDismissed
}: {
  client: string;
  testMode: boolean;
  enabled: boolean;
  onViewed: () => void;
  onDismissed: () => void;
}) {
  const [status, setStatus] = useState<RewardedAdStatus>("idle");
  const showRef = useRef<(() => void) | null>(null);
  const cbs = useRef({ onViewed, onDismissed });
  cbs.current = { onViewed, onDismissed };
  const probing = useRef(false);
  const retryTimer = useRef<number | null>(null);

  const probe = useCallback(() => {
    if (!window.adBreak || probing.current) return;
    probing.current = true;
    showRef.current = null;
    let offered = false;
    window.adBreak({
      type: "reward",
      name: "shop_reward",
      beforeReward: (showAdFn) => {
        offered = true;
        showRef.current = showAdFn;
        setStatus("available");
      },
      adViewed: () => {
        setStatus("viewed");
        cbs.current.onViewed();
      },
      adDismissed: () => {
        setStatus("dismissed");
        cbs.current.onDismissed();
      },
      adBreakDone: (info) => {
        probing.current = false;
        showRef.current = null;
        if (!offered) setStatus("unavailable");
        // Re-arm later so another ad can be offered (frequency caps apply on Google's side).
        if (retryTimer.current) window.clearTimeout(retryTimer.current);
        const delay = info.breakStatus === "viewed" || info.breakStatus === "dismissed" ? 35_000 : 60_000;
        retryTimer.current = window.setTimeout(() => {
          setStatus((s) => (s === "showing" ? s : "loading"));
          probe();
        }, delay);
      }
    });
  }, []);

  useEffect(() => {
    if (!enabled || !client) return;
    let active = true;
    setStatus("loading");
    loadAdPlacement(client, testMode)
      .then(() => {
        if (active) probe();
      })
      .catch(() => {
        // adsbygoogle.js failed to load: almost always an ad blocker.
        if (active) setStatus("blocked");
      });
    return () => {
      active = false;
      if (retryTimer.current) window.clearTimeout(retryTimer.current);
    };
  }, [client, testMode, enabled, probe]);

  const show = useCallback(() => {
    const fn = showRef.current;
    if (!fn) return false;
    showRef.current = null;
    setStatus("showing");
    fn();
    return true;
  }, []);

  return { status, show, hasAd: status === "available" };
}
