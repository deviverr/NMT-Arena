// LEGACY: client-computed session hash used by the beta extension (no attempt_id).
// The authoritative integrity pipeline lives in ./integrity.ts + /api/attempts/start.
import type { LegacySessionSubmission as SessionSubmission } from "./schemas";

export type AntiCheatResult = {
  ok: boolean;
  reasons: string[];
};

export function validateSessionPlausibility(session: SessionSubmission): AntiCheatResult {
  const reasons: string[] = [];
  if (session.score > session.total_questions) reasons.push("score_exceeds_total");
  if (session.total_questions < 3) reasons.push("too_few_questions");
  if (session.time_spent_seconds < session.total_questions * 5) reasons.push("too_fast");
  if (session.fingerprint.completedAt <= session.fingerprint.startedAt) reasons.push("invalid_timing");
  if (session.fingerprint.visibilityChanges > 20) reasons.push("too_many_visibility_changes");
  const eventCount = session.fingerprint.answerEvents.length;
  if (eventCount > 0 && eventCount < Math.min(session.score, session.total_questions) * 0.25) reasons.push("low_interaction_trace");
  return { ok: reasons.length === 0, reasons };
}

export type SessionHashInput = {
  userId: string;
  sourceUrl: string;
  score: number;
  total: number;
  startedAt: number;
};

export async function createSessionHash(input: SessionHashInput): Promise<string> {
  const minuteWindow = Math.floor(input.startedAt / 60000);
  const payload = `${input.userId}:${input.sourceUrl}:${input.score}:${input.total}:${minuteWindow}`;
  const bytes = new TextEncoder().encode(payload);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

// The client computes the hash; we recompute server-side from trusted user id +
// submitted fields and compare. A mismatch means the payload was tampered with.
export async function verifySessionHash(submitted: string, input: SessionHashInput): Promise<boolean> {
  const expected = await createSessionHash(input);
  if (expected.length !== submitted.length) return false;
  let mismatch = 0;
  for (let i = 0; i < expected.length; i += 1) {
    mismatch |= expected.charCodeAt(i) ^ submitted.charCodeAt(i);
  }
  return mismatch === 0;
}
