/** Rules for starting an attempt and for resending a finished test, shared by the extension and the app. */

/** The server rejects older attempts with 410, so an unsent result is useless after this. */
export const UNSENT_TTL_MS = 6 * 3600_000;

/** Pauses between the automatic resends right after a test is finished. */
export const SUBMIT_RETRY_DELAYS = [3000, 10_000];

/** 409 may mean "still being processed", so it is retried this many times before it is final. */
const MAX_CONFLICT_RETRIES = 2;

/**
 * True when resending can't help. `status` is 0 when there was no usable response; `conflicts` is
 * the number of earlier 409 answers for the same attempt.
 */
export function isFinalSubmitStatus(status: number, conflicts: number): boolean {
  if (status === 409) return conflicts >= MAX_CONFLICT_RETRIES;
  return status >= 400 && status < 500 && status !== 401 && status !== 408 && status !== 429;
}

/** An attempt may start this long after the first answer, e.g. when the first request failed. */
const LATE_START_MS = 60_000;

/**
 * The server counts time from the start of the attempt, so one that starts deep into a test looks
 * too fast to be honest and could get the student a sanction. Better not to count that test.
 */
export function isTooLateToStart(firstAnswerAt: number | null, now: number): boolean {
  return firstAnswerAt !== null && now - firstAnswerAt > LATE_START_MS;
}

/** Pauses before asking for an attempt again after a network or server failure. */
export const START_RETRY_DELAYS = [5000, 15_000, 30_000];

export const TOO_LATE_MESSAGE_UA = "Цей тест не зарахується: спроба не розпочалася на його початку. Онови сторінку й почни тест заново.";
