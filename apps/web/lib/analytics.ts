// Dependency-free PostHog product analytics via the HTTP capture API.
// Works in both server (route handlers) and client code, and is a complete no-op
// when no key is configured - so the app behaves identically before keys are added.
//
// Client behavioural tracking (pageviews) is additionally gated behind cookie consent
// (see components/analytics/ConsentBanner.tsx). Server-side product/revenue events are
// tied to authenticated users who accepted the Terms at signup.

const HOST = process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://eu.i.posthog.com";
const KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY || "";

export const ANALYTICS_ENABLED = Boolean(KEY);

// Canonical funnel/revenue events - keep names stable; dashboards depend on them.
export const AnalyticsEvent = {
  signup: "signup",
  extensionConnected: "extension_connected",
  sessionSubmitted: "session_submitted",
  coinsEarned: "coins_earned",
  shopViewed: "shop_viewed",
  cosmeticPurchased: "cosmetic_purchased",
  cosmeticEquipped: "cosmetic_equipped",
  backpackPurchased: "backpack_purchased",
  adWatched: "ad_watched",
  seasonTierClaimed: "season_tier_claimed",
  duelCreated: "duel_created",
  duelPlayed: "duel_played",
  pageview: "$pageview"
} as const;

export type AnalyticsEventName = (typeof AnalyticsEvent)[keyof typeof AnalyticsEvent];

type CaptureArgs = {
  distinctId?: string | null;
  properties?: Record<string, unknown>;
};

// Fire-and-forget. Analytics must never throw into the request/render path.
export async function capture(event: AnalyticsEventName | string, args: CaptureArgs = {}): Promise<void> {
  if (!KEY) return;
  try {
    await fetch(`${HOST.replace(/\/$/, "")}/capture/`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        api_key: KEY,
        event,
        distinct_id: args.distinctId || "anonymous",
        properties: { ...args.properties, $lib: "nmt-arena" },
        timestamp: new Date().toISOString()
      }),
      keepalive: true
    });
  } catch {
    /* swallow - analytics outages must not affect users */
  }
}
