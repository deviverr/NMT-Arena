/** Rules for resending a finished test to POST /api/sessions, shared by the extension and the app. */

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
