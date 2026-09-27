/**
 * Coin reasons that come from gameplay activity. Everything else (purchase, promo_code,
 * admin_adjust, refund, and spending) is money/gift-derived and must survive a reset.
 */
export const ACTIVITY_COIN_REASONS = ["test_bonus", "rewarded_ad", "season_reward", "duel_reward"] as const;

/** Pure: new coin balance after removing activity-earned coins (never below 0). */
export function balanceAfterReset(currentBalance: number, activityEarned: number) {
  return Math.max(0, Math.floor(currentBalance) - Math.max(0, Math.floor(activityEarned)));
}

