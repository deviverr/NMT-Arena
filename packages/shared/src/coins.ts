// Virtual currency ("віртуальна гривня" / coins) - a soft, cosmetics-only currency.
// Kept deliberately separate from XP (see xp.ts): coins never affect ranks or leaderboards.
// The DB also enforces a daily earn cap in award_coins(); this is the per-test award.

export type CoinBreakdown = {
  completion: number;
  performance: number;
  total: number;
};

const COMPLETION_REWARD = 5;
const PERFORMANCE_RATE = 0.08; // fraction of earned XP converted to coins
const MAX_PER_TEST = 50;

// Coins awarded as a small bonus at the end of a (non-flagged) test.
// Scales gently with the XP earned so better runs feel rewarding, but is capped low
// so the shop economy leans on real-money backpacks / opt-in ads, not grinding.
export function calculateCoinBonus(xpEarned: number): CoinBreakdown {
  const safeXp = Math.max(0, xpEarned);
  const completion = safeXp > 0 ? COMPLETION_REWARD : 0;
  const performance = Math.floor(safeXp * PERFORMANCE_RATE);
  const total = Math.min(completion + performance, MAX_PER_TEST);
  return { completion, performance, total };
}
