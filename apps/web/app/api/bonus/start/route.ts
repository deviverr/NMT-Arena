// Neutral path for the rewarded-bonus flow. Ad blockers filter URLs containing "/ads/",
// which would break the first-party fallback for users with a blocker. Same logic,
// same nonce and the same shared daily limit as /api/ads/start.
export { GET, POST } from "../../ads/start/route";

export const dynamic = "force-dynamic";
