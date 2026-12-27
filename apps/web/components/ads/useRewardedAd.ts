"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { loadAdsScript } from "@/components/ads/adsense";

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

let readyPromise: Promise<void> | null = null;

/** Loads adsbygoogle.js and sets up its rewarded-ads part once. */
function loadAdPlacement(client: string, testMode: boolean): Promise<void> {
  if (readyPromise) return readyPromise;
  readyPromise = new Promise<void>((resolve, reject) => {
    const w = window;
    w.adBreak = w.adConfig = function (o: unknown) {
      (w.adsbygoogle = w.adsbygoogle || ([] as unknown as NonNullable<Window["adsbygoogle"]>)).push(o);
    };
    loadAdsScript(client, testMode, () => {
      readyPromise = null;
      reject(new Error("adsbygoogle failed to load"));
    });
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
