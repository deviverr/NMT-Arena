import type { ContentSignals } from "@nmt-arena/zno-tracker";

/**
 * Time the app itself spent in the background (home button, app switcher, notification
 * shade) during an attempt. On a phone this is the equivalent of switching tabs. The WebView
 * may or may not fire its own visibilitychange for the same event, so the app's numbers are
 * merged with max() rather than added, never double counting.
 */
export type AppAway = { count: number; ms: number; since: number | null };

export const emptyAway = (): AppAway => ({ count: 0, ms: 0, since: null });

export function awayStart(state: AppAway, now: number): AppAway {
  return state.since !== null ? state : { count: state.count + 1, ms: state.ms, since: now };
}

export function awayEnd(state: AppAway, now: number): AppAway {
  return state.since === null ? state : { count: state.count, ms: state.ms + Math.max(0, now - state.since), since: null };
}

/** Forgets time away so far; if the app is in the background right now, counting goes on from `now`. */
export function awayRestart(state: AppAway, now: number): AppAway {
  return state.since === null ? emptyAway() : awayStart(emptyAway(), now);
}

const MAX_MS = 24 * 3600_000;

export function mergeAppSignals(page: ContentSignals, away: AppAway, now: number): ContentSignals {
  const closed = awayEnd(away, now);
  return {
    ...page,
    hidden_count: Math.min(10_000, Math.max(page.hidden_count ?? 0, closed.count)),
    hidden_ms: Math.min(MAX_MS, Math.max(page.hidden_ms ?? 0, Math.round(closed.ms)))
  };
}
