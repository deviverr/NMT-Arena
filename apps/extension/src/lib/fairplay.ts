import { matchAiUrl } from "@nmt-arena/shared";
import type { FairPlayState } from "./storage";

/**
 * Pure state transitions for fair-play mode. Only URLs of tabs are inspected
 * (hostname match against AI_HOST_PATTERNS) — never page content.
 */
const MAX_IDS = 50;

export function initFairPlay(openTabUrls: ReadonlyArray<string | undefined>): FairPlayState {
  const ids = new Set<string>();
  for (const url of openTabUrls) {
    const id = matchAiUrl(url);
    if (id) ids.add(id);
  }
  return { ai_tabs_open: [...ids].slice(0, MAX_IDS), ai_tab_switches: 0, ai_tab_ms: 0, ai_active_since: null };
}

/** An AI tab exists (opened/navigated) but is not necessarily focused. */
export function noteTabUrl(state: FairPlayState, url: string | undefined): FairPlayState {
  const id = matchAiUrl(url);
  if (!id || state.ai_tabs_open.includes(id) || state.ai_tabs_open.length >= MAX_IDS) return state;
  return { ...state, ai_tabs_open: [...state.ai_tabs_open, id] };
}

/** The user's focused tab changed to `url` (null = browser lost focus). */
export function focusChanged(state: FairPlayState, url: string | null | undefined, now: number): FairPlayState {
  const id = matchAiUrl(url);
  let next = noteTabUrl(state, url ?? undefined);
  if (id) {
    if (next.ai_active_since === null) next = { ...next, ai_tab_switches: next.ai_tab_switches + 1, ai_active_since: now };
    return next;
  }
  return closeSpan(next, now);
}

export function closeSpan(state: FairPlayState, now: number): FairPlayState {
  if (state.ai_active_since === null) return state;
  const ms = Math.max(0, now - state.ai_active_since);
  return { ...state, ai_tab_ms: Math.min(24 * 3600_000, state.ai_tab_ms + ms), ai_active_since: null };
}
