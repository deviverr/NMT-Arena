const SCRIPT_ID = "nmt-adsense-h5";

/**
 * Adds adsbygoogle.js once; rewarded ads and page units share it. Ads are ALWAYS non-personalized
 * and tagged for child treatment (most players are minors), see the privacy policy.
 */
export function loadAdsScript(client: string, testMode: boolean, onError?: () => void) {
  const w = window;
  w.adsbygoogle = w.adsbygoogle || ([] as unknown as NonNullable<Window["adsbygoogle"]>);
  w.adsbygoogle.requestNonPersonalizedAds = 1;
  if (document.getElementById(SCRIPT_ID)) return;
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
    // A later call may try again.
    s.remove();
    onError?.();
  };
  document.head.appendChild(s);
}
