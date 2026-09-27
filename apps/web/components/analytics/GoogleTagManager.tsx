"use client";

import Script from "next/script";

interface Props {
  gaId?: string;    // GA4 measurement ID:  G-XXXXXXXXXX
  adsId?: string;   // Google Ads ID:       AW-XXXXXXXXX
}

// Loads gtag.js with Google Consent Mode v2 defaults set to "denied".
// Consent is upgraded to "granted" by ConsentBanner when the user accepts.
// Without consent, GA4 operates cookie-less and Ads does not track personally.
export function GoogleTagManager({ gaId, adsId }: Props) {
  const primaryId = gaId || adsId;
  if (!primaryId) return null;

  const initScript = [
    "window.dataLayer=window.dataLayer||[];",
    "function gtag(){dataLayer.push(arguments)}",
    "gtag('consent','default',{",
    "  ad_storage:'denied',",
    "  analytics_storage:'denied',",
    "  ad_user_data:'denied',",
    "  ad_personalization:'denied',",
    "  wait_for_update:500",
    "});",
    "gtag('js',new Date());",
    gaId  ? `gtag('config','${gaId}');`  : "",
    adsId ? `gtag('config','${adsId}');` : "",
  ].filter(Boolean).join("\n");

  return (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${primaryId}`}
        strategy="afterInteractive"
      />
      <Script id="gtag-init" strategy="afterInteractive">
        {initScript}
      </Script>
    </>
  );
}
