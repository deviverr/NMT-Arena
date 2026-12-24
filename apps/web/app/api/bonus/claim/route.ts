// Neutral path for claiming the rewarded bonus (see ../start/route.ts). Same handler,
// same daily cap and reason as /api/ads/reward.
export { POST } from "../../ads/reward/route";

export const dynamic = "force-dynamic";
