"use client";

import { useEffect, useRef, useState } from "react";
import type { SpotPlace } from "@nmt-arena/shared";
import { loadAdsScript } from "@/components/ads/adsense";
import { SpotCard } from "@/components/spots/SpotCard";
import { onConsent, readConsent } from "@/lib/consent";
import type { GoogleUnit, SpotAnswer } from "@/lib/spots";
import { cn } from "@/lib/utils";

/** Our banner for this page, else a Google unit (only after "Прийняти"), else nothing. */
export function PageSpot({ place, className }: { place: SpotPlace; className?: string }) {
  const [answer, setAnswer] = useState<SpotAnswer | null>(null);

  useEffect(() => {
    const stop = new AbortController();
    fetch(`/api/spots?place=${place}`, { signal: stop.signal })
      .then((res) => (res.ok ? (res.json() as Promise<SpotAnswer>) : null))
      .then(setAnswer)
      .catch(() => undefined);
    return () => stop.abort();
  }, [place]);

  if (answer?.spot) return <SpotCard spot={answer.spot} className={className} />;
  if (answer?.google) return <GoogleSpot unit={answer.google} className={className} />;
  return null;
}

function GoogleSpot({ unit, className }: { unit: GoogleUnit; className?: string }) {
  const [allowed, setAllowed] = useState(false);
  const [failed, setFailed] = useState(false);
  const requested = useRef(false);

  useEffect(() => {
    const update = () => setAllowed(readConsent() === "accepted");
    update();
    return onConsent(update);
  }, []);

  useEffect(() => {
    if (!allowed || requested.current) return;
    requested.current = true;
    loadAdsScript(unit.client, unit.test, () => setFailed(true));
    window.adsbygoogle!.push({});
  }, [allowed, unit]);

  if (!allowed || failed) return null;
  return (
    // Google marks a unit it has no ad for; the label goes away with it.
    <aside aria-label="Реклама" className={cn("text-center has-[[data-ad-status=unfilled]]:hidden", className)}>
      <p className="mb-1 text-xs text-subtle">Реклама</p>
      <ins
        className="adsbygoogle"
        style={{ display: "block" }}
        data-ad-client={unit.client}
        data-ad-slot={unit.slot}
        data-ad-format="auto"
        data-full-width-responsive="true"
        data-tag-for-age-treatment="1"
        {...(unit.test ? { "data-adtest": "on" } : {})}
      />
    </aside>
  );
}
