// Pure XP policy helpers used by the session pipeline (unit-tested).

/** Multiplier for re-taking the same test within 7 days (prior completions in that window). */
export function repeatMultiplier(priorCompletions7d: number): number {
  if (priorCompletions7d <= 0) return 1;
  if (priorCompletions7d === 1) return 0.5;
  return 0.25;
}

export type XpComposition = {
  baseXp: number;
  integrityMultiplier: number;
  repeatMultiplier: number;
  /** 0.5 when an active sanction halves clean sessions, else 1 */
  sanctionMultiplier: number;
  multiplier: number;
  xp: number;
};

export function composeXp(input: {
  baseXp: number;
  integrityStatus: "clean" | "reduced" | "voided";
  integrityMultiplier: number;
  priorCompletions7d: number;
  hasActiveSanction: boolean;
}): XpComposition {
  const integrity = input.integrityStatus === "voided" ? 0 : input.integrityMultiplier;
  const repeat = repeatMultiplier(input.priorCompletions7d);
  const sanction = input.hasActiveSanction && input.integrityStatus === "clean" ? 0.5 : 1;
  const multiplier = Math.round(integrity * repeat * sanction * 100) / 100;
  const xp = Math.max(0, Math.floor(Math.max(0, input.baseXp) * integrity * repeat * sanction));
  return {
    baseXp: input.baseXp,
    integrityMultiplier: integrity,
    repeatMultiplier: repeat,
    sanctionMultiplier: sanction,
    multiplier,
    xp
  };
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? (sorted[mid] ?? 0) : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

/** Statistical outlier: near-perfect score in far less time than typical accepted sessions. */
export function isStatisticalOutlier(input: {
  priorSessions: number;
  medianSeconds: number;
  scorePercent: number;
  serverSeconds: number;
}): boolean {
  return (
    input.priorSessions >= 10 &&
    input.medianSeconds > 0 &&
    input.scorePercent >= 90 &&
    input.serverSeconds < 0.4 * input.medianSeconds
  );
}

/** Minimum realistic duration when the test registry has no better value. */
export function defaultMinSeconds(questionCount: number | null | undefined) {
  return Math.max(60, (questionCount ?? 0) * 20);
}

/**
 * The streak that still counts today. The stored value is only updated by the next test or by
 * the nightly job, so a broken streak must not keep its XP multiplier until then.
 */
export function effectiveStreak(
  profile: { current_streak: number; last_active_date: string | null; streak_freezes: number },
  today: string
): number {
  if (!profile.last_active_date) return 0;
  const days = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${profile.last_active_date}T00:00:00Z`)) / 86_400_000);
  return days <= 1 || (days === 2 && profile.streak_freezes > 0) ? profile.current_streak : 0;
}

/** Whether this test and the ones that overlap it could have been done one after another. */
export function fitsInTime(input: {
  startedAt: Date;
  now: Date;
  minSeconds: number;
  others: { startedAt: Date; minSeconds: number }[];
}): boolean {
  if (input.others.length === 0) return true;
  const from = Math.min(input.startedAt.getTime(), ...input.others.map((o) => o.startedAt.getTime()));
  const available = (input.now.getTime() - from) / 1000;
  return available >= input.others.reduce((sum, o) => sum + o.minSeconds, input.minSeconds);
}
