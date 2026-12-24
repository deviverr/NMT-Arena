import {
  INTEGRITY_MESSAGES_UA,
  badges,
  calculateCoinBonus,
  calculateXP,
  dynamicMinSeconds,
  getLevel,
  isDynamicTestKey,
  parseTestKey,
  testKeyToUrl,
  sanctionHours,
  sanctionPenaltyXp,
  scoreIntegrity,
  validateSessionPlausibility,
  verifySessionHash,
  type IntegrityVerdict,
  type LegacySessionSubmission,
  type SessionResult,
  type SessionSubmission
} from "@nmt-arena/shared";
import type { Json } from "@nmt-arena/supabase";
import type { ServiceClient } from "@/lib/supabase/server";
import { awardBadges } from "@/lib/badges";
import { sendPush } from "@/lib/push";
import { kyivDateString } from "@/lib/kyiv";
import { composeXp, defaultMinSeconds, isStatisticalOutlier } from "@/lib/xp-rules";

export const ATTEMPT_MAX_AGE_MS = 6 * 60 * 60 * 1000;
export const ATTEMPT_REUSE_MS = 3 * 60 * 60 * 1000;
const REPEAT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const SANCTION_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
/** Legacy (hash-only) submissions: accepted at half XP, never coins, always reviewed. */
export const LEGACY_XP_MULTIPLIER = 0.5;

/** Response: SessionResult (extension v2) + beta fields the old popup/HUD reads. */
export type SessionResponse = SessionResult & {
  coins_earned: number;
  new_coin_balance: number;
  level: number;
  profile: {
    username: string;
    display_name: string | null;
    avatar_url: string | null;
    total_xp: number;
    current_rank: string;
    current_streak: number;
    tests_completed: number;
    coin_balance: number;
  } | null;
  legacy?: true;
};

export type SessionOutcome =
  | { ok: true; result: SessionResponse }
  | { ok: false; status: number; error: string; reasons?: string[] };

type ScoredSession = {
  verdict: IntegrityVerdict;
  reasons: string[];
  review: boolean;
};

/**
 * Applies server-side adjustments on top of the shared integrity verdict.
 * Kept separate so the thresholds stay in one place.
 */
export function finalizeVerdict(
  verdict: IntegrityVerdict,
  extra: { questionCountMismatch: boolean; questionCountVerified: boolean; statisticalOutlier: boolean }
): ScoredSession {
  const reasons = [...verdict.reasons];
  let review = verdict.review;
  let adjusted = verdict;
  if (extra.questionCountMismatch) {
    reasons.push("question_count_mismatch");
    review = true;
    if (extra.questionCountVerified && adjusted.status === "clean") {
      adjusted = { ...adjusted, status: "reduced", multiplier: 0.5, score: Math.min(adjusted.score, 79) };
    }
  }
  if (extra.statisticalOutlier) {
    reasons.push("statistical_outlier");
    review = true;
  }
  return { verdict: { ...adjusted, reasons, review }, reasons, review };
}

/**
 * Coins (гривеньки) policy: beta's formula on the XP actually awarded, but only for
 * accepted sessions (not voided, not legacy) of users without an active/new sanction
 * and not shadow-banned.
 */
export function coinsForSession(input: {
  xpAwarded: number;
  status: IntegrityVerdict["status"];
  legacy: boolean;
  sanctioned: boolean;
  shadowBanned: boolean;
}): number {
  if (input.legacy || input.sanctioned || input.shadowBanned || input.status === "voided") return 0;
  return calculateCoinBonus(input.xpAwarded).total;
}

async function rpcOrThrow<T>(promise: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
  const { data, error } = await promise;
  if (error) throw error;
  return data;
}

async function notifySafe(service: ServiceClient, userId: string, type: string, title: string, body: string, link: string) {
  const { error } = await service.from("notifications").insert({ user_id: userId, type, title, body, link });
  if (error) console.error("[sessions] notification failed", error.message);
  else await sendPush(service, userId, { title, body, link });
}

type ProfileRow = {
  id: string;
  total_xp: number;
  current_rank: string;
  current_streak: number;
  tests_completed: number;
  shadow_banned: boolean;
  is_banned: boolean;
};

async function loadProfile(service: ServiceClient, userId: string): Promise<ProfileRow | null> {
  const { data, error } = await service
    .from("profiles")
    .select("id, total_xp, current_rank, current_streak, tests_completed, shadow_banned, is_banned")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  return data as ProfileRow | null;
}

async function activeSanction(service: ServiceClient, userId: string) {
  const { data, error } = await service
    .from("active_sanctions")
    .select("id, kind, expires_at")
    .eq("user_id", userId)
    .order("expires_at", { ascending: false, nullsFirst: true })
    .limit(1);
  if (error) throw error;
  return (data ?? [])[0] ?? null;
}

// ---------------------------------------------------------------------------
// v2: attempt-based submissions (extension >= 1.0)
// ---------------------------------------------------------------------------

export async function processSessionSubmission(
  service: ServiceClient,
  userId: string,
  payload: SessionSubmission,
  now = new Date()
): Promise<SessionOutcome> {
  // 1. Attempt must exist and belong to the user.
  const { data: attempt, error: attemptError } = await service
    .from("test_attempts")
    .select("id, user_id, test_key, started_at, consumed_at, fair_play")
    .eq("id", payload.attempt_id)
    .eq("user_id", userId)
    .maybeSingle();
  if (attemptError) throw attemptError;
  if (!attempt) return { ok: false, status: 404, error: "Спробу не знайдено. Почни тест заново." };
  if (attempt.consumed_at) return { ok: false, status: 409, error: "Цю спробу вже зараховано." };
  const startedAt = new Date(attempt.started_at);
  if (now.getTime() - startedAt.getTime() > ATTEMPT_MAX_AGE_MS) {
    return { ok: false, status: 410, error: "Спроба застаріла. Почни тест заново." };
  }

  // 2. Atomically consume it (concurrent submissions: only one wins).
  const { data: consumed, error: consumeError } = await service
    .from("test_attempts")
    .update({ consumed_at: now.toISOString() })
    .eq("id", attempt.id)
    .eq("user_id", userId)
    .is("consumed_at", null)
    .select("id")
    .maybeSingle();
  if (consumeError) throw consumeError;
  if (!consumed) return { ok: false, status: 409, error: "Цю спробу вже зараховано." };

  try {
    return await scoreAndStore(service, userId, payload, attempt.test_key, startedAt, now);
  } catch (error) {
    // Release the attempt only if no session got linked, so the client can retry.
    await service.from("test_attempts").update({ consumed_at: null }).eq("id", attempt.id).is("session_id", null);
    throw error;
  }
}

async function scoreAndStore(
  service: ServiceClient,
  userId: string,
  payload: SessionSubmission,
  testKey: string,
  startedAt: Date,
  now: Date
): Promise<SessionOutcome> {
  const serverSeconds = Math.max(1, Math.round((now.getTime() - startedAt.getTime()) / 1000));

  const [testRes, profile, sanction, repeatRes, stats] = await Promise.all([
    service.from("tests").select("key, subject_id, question_count, verified, min_seconds").eq("key", testKey).single(),
    loadProfile(service, userId),
    activeSanction(service, userId),
    service
      .from("test_sessions")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("test_key", testKey)
      .gte("created_at", new Date(now.getTime() - REPEAT_WINDOW_MS).toISOString()),
    rpcOrThrow(service.rpc("test_duration_stats", { p_test_key: testKey, p_exclude_user: userId }))
  ]);
  if (testRes.error) throw testRes.error;
  if (repeatRes.error) throw repeatRes.error;
  if (!profile) return { ok: false, status: 404, error: "Профіль не знайдено" };
  if (profile.is_banned) return { ok: false, status: 403, error: "Акаунт заблоковано" };
  const test = testRes.data;
  const priorCompletions7d = repeatRes.count ?? 0;

  // 3. Question count sanity. Topic / list tests: client count, unverified, per-submission minimum.
  const dynamic = isDynamicTestKey(testKey);
  let questionCountMismatch = false;
  if (dynamic) {
    test.min_seconds = dynamicMinSeconds(payload.total_questions);
  } else if (test.question_count !== null && test.question_count !== payload.total_questions) {
    questionCountMismatch = true;
  } else if (test.question_count === null && !test.verified) {
    const minSeconds = Math.max(test.min_seconds, defaultMinSeconds(payload.total_questions));
    const { error } = await service
      .from("tests")
      .update({ question_count: payload.total_questions, min_seconds: minSeconds })
      .eq("key", testKey)
      .is("question_count", null);
    if (error) throw error;
    test.min_seconds = minSeconds;
  }
  const totalQuestions = !dynamic && test.verified && test.question_count ? test.question_count : payload.total_questions;
  const score = Math.min(payload.score, totalQuestions);
  const scorePercent = Number(((score / totalQuestions) * 100).toFixed(2));

  // 4. Integrity.
  const baseVerdict = scoreIntegrity(payload.signals, {
    totalQuestions,
    serverSeconds,
    minSeconds: test.min_seconds,
    scorePercent
  });
  const statRow = Array.isArray(stats) ? stats[0] : undefined;
  const statisticalOutlier = isStatisticalOutlier({
    priorSessions: Number(statRow?.sessions ?? 0),
    medianSeconds: Number(statRow?.median_seconds ?? 0),
    scorePercent,
    serverSeconds
  });
  const { verdict, reasons, review } = finalizeVerdict(baseVerdict, {
    questionCountMismatch,
    questionCountVerified: test.verified,
    statisticalOutlier
  });

  // 5. XP composition.
  const breakdown = calculateXP(score, totalQuestions, serverSeconds, profile.current_streak);
  const composed = composeXp({
    baseXp: breakdown.total,
    integrityStatus: verdict.status,
    integrityMultiplier: verdict.multiplier,
    priorCompletions7d,
    hasActiveSanction: !!sanction
  });

  // Subject: the registry is authoritative; fall back to the client hint.
  let subjectId = test.subject_id;
  let subjectSlug: string | null = null;
  if (subjectId !== null) {
    const { data } = await service.from("subjects").select("slug").eq("id", subjectId).maybeSingle();
    subjectSlug = data?.slug ?? null;
  } else if (payload.subject_slug) {
    const { data } = await service.from("subjects").select("id, slug").eq("slug", payload.subject_slug).maybeSingle();
    subjectId = data?.id ?? null;
    subjectSlug = data?.slug ?? null;
  }

  const integrityJson = {
    status: verdict.status,
    score: verdict.score,
    reasons,
    signals: payload.signals,
    server_seconds: serverSeconds,
    client_seconds: payload.client_time_spent_seconds ?? null,
    submitted_total_questions: payload.total_questions,
    base_xp: breakdown.total,
    repeat_multiplier: composed.repeatMultiplier,
    sanction_multiplier: composed.sanctionMultiplier,
    prior_completions_7d: priorCompletions7d
  };

  // 6. Store the session (xp_earned updated after award_xp applies caps).
  const { data: session, error: insertError } = await service
    .from("test_sessions")
    .insert({
      user_id: userId,
      attempt_id: payload.attempt_id,
      test_key: testKey,
      subject_id: subjectId,
      source_site: "zno.osvita.ua",
      source_url: testKeyToUrl(testKey),
      score,
      total_questions: totalQuestions,
      score_percent: scorePercent,
      time_spent_seconds: serverSeconds,
      xp_earned: 0,
      streak_at_time: profile.current_streak,
      speed_bonus: breakdown.speedBonus,
      streak_bonus: Math.max(0, breakdown.total - breakdown.base - breakdown.speedBonus),
      integrity_score: verdict.score,
      integrity: integrityJson as unknown as Json,
      xp_multiplier: composed.multiplier,
      review_status: review ? "pending" : "ok",
      is_flagged: verdict.status !== "clean",
      fingerprint: {
        user_agent: payload.signals.user_agent ?? null,
        viewport: payload.signals.viewport ?? null
      } as Json
    })
    .select("id")
    .single();
  if (insertError) throw insertError;

  const { error: linkError } = await service.from("test_attempts").update({ session_id: session.id }).eq("id", payload.attempt_id);
  if (linkError) throw linkError;

  // 7. Sanction for AI usage (escalates with prior offences).
  let sanctionUntil: string | null = sanction?.expires_at ?? null;
  let sanctionIssued = false;
  if (verdict.sanction) {
    sanctionUntil = await issueIntegritySanction(service, userId, session.id, now);
    sanctionIssued = true;
  }

  return applySideEffects(service, {
    userId,
    sessionId: session.id,
    now,
    profile,
    status: verdict.status,
    xpToAward: verdict.status === "voided" ? 0 : composed.xp,
    legacy: false,
    sanctioned: sanctionIssued || !!sanction,
    sanctionIssued,
    sanctionUntil,
    subjectId,
    subjectSlug,
    scorePercent,
    totalQuestions,
    serverSeconds,
    minSeconds: test.min_seconds,
    integrityScore: verdict.score
  });
}

async function issueIntegritySanction(service: ServiceClient, userId: string, sessionId: string, now: Date) {
  const { count, error } = await service
    .from("user_sanctions")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .in("kind", ["ai_suspect", "cheating"])
    .is("revoked_at", null)
    .gte("created_at", new Date(now.getTime() - SANCTION_WINDOW_MS).toISOString());
  if (error) throw error;
  const prior = count ?? 0;
  const expires = new Date(now.getTime() + sanctionHours(prior) * 3600 * 1000).toISOString();
  const penalty = sanctionPenaltyXp(prior);
  const { data: before, error: beforeError } = await service.from("profiles").select("total_xp").eq("id", userId).single();
  if (beforeError) throw beforeError;
  // total_xp is floored at 0, so only what was actually deducted is refundable later.
  const deducted = Math.min(penalty, before.total_xp);
  if (deducted > 0) {
    await rpcOrThrow(service.rpc("award_xp", { p_user_id: userId, p_amount: -deducted, p_reason: "penalty", p_session_id: sessionId }));
  }
  const { error: sanctionError } = await service.from("user_sanctions").insert({
    user_id: userId,
    kind: "ai_suspect",
    reason: "integrity",
    session_id: sessionId,
    xp_penalty: deducted,
    expires_at: expires
  });
  if (sanctionError) throw sanctionError;
  return expires;
}

// ---------------------------------------------------------------------------
// Shared side effects, in order:
// award_xp → award_coins → update_streak → advance_quests → add_season_xp →
// settle_duel_for_session → daily challenge → badges → notifications
// ---------------------------------------------------------------------------

type SideEffectInput = {
  userId: string;
  sessionId: string;
  now: Date;
  profile: ProfileRow;
  status: IntegrityVerdict["status"];
  xpToAward: number;
  legacy: boolean;
  sanctioned: boolean;
  sanctionIssued: boolean;
  sanctionUntil: string | null;
  subjectId: number | null;
  subjectSlug: string | null;
  scorePercent: number;
  totalQuestions: number;
  serverSeconds: number;
  minSeconds: number;
  integrityScore: number;
};

async function applySideEffects(service: ServiceClient, input: SideEffectInput): Promise<SessionOutcome> {
  const { userId, sessionId, now } = input;
  let xpEarned = 0;
  let coinsEarned = 0;
  let badgesEarned: string[] = [];
  let dailyChallenge = { won: false, xp: 0, first: false };

  if (input.status !== "voided") {
    // 1. XP
    if (input.xpToAward > 0) {
      xpEarned = (await rpcOrThrow(service.rpc("award_xp", {
        p_user_id: userId,
        p_amount: input.xpToAward,
        p_reason: "test_complete",
        p_session_id: sessionId
      }))) ?? 0;
      if (xpEarned !== 0) {
        const { error } = await service.from("test_sessions").update({ xp_earned: xpEarned }).eq("id", sessionId);
        if (error) throw error;
      }
    }

    // 2. Coins (гривеньки)
    const coins = coinsForSession({
      xpAwarded: xpEarned,
      status: input.status,
      legacy: input.legacy,
      sanctioned: input.sanctioned,
      shadowBanned: input.profile.shadow_banned
    });
    if (coins > 0) {
      coinsEarned = Number((await rpcOrThrow(service.rpc("award_coins", {
        p_user_id: userId,
        p_amount: coins,
        p_reason: "test_bonus",
        p_session_id: sessionId
      }))) ?? 0);
    }

    // 3–6. Streak, quests, season, duels
    await rpcOrThrow(service.rpc("update_streak", { p_user_id: userId }));
    await rpcOrThrow(service.rpc("advance_quests", {
      p_user_id: userId,
      p_score_percent: input.scorePercent,
      p_subject_slug: input.subjectSlug ?? ""
    }));
    if (xpEarned > 0) {
      await rpcOrThrow(service.rpc("add_season_xp", { p_user_id: userId, p_amount: xpEarned }));
    }
    if (input.subjectId !== null) {
      await rpcOrThrow(service.rpc("settle_duel_for_session", {
        p_user_id: userId,
        p_subject_id: input.subjectId,
        p_score_percent: input.scorePercent,
        p_session_id: sessionId
      }));
    }

    // 7. Daily challenge (legacy submissions are not eligible)
    if (!input.legacy) {
      dailyChallenge = await completeDailyChallenge(service, userId, sessionId, input.subjectId, input.scorePercent, now);
    }

    // 8. Badges
    const { data: fresh, error: freshError } = await service
      .from("profiles")
      .select("current_rank, current_streak, tests_completed")
      .eq("id", userId)
      .single();
    if (freshError) throw freshError;
    badgesEarned = await awardBadges(service, {
      userId,
      sessionId,
      now,
      scorePercent: input.scorePercent,
      totalQuestions: input.totalQuestions,
      serverSeconds: input.serverSeconds,
      minSeconds: input.minSeconds,
      testsCompleted: fresh.tests_completed,
      currentStreak: fresh.current_streak,
      currentRank: fresh.current_rank,
      dailyChallengeWon: dailyChallenge.won
    });
  }

  // 9. Notifications (best effort)
  if (input.sanctionIssued) {
    await notifySafe(service, userId, "sanction", "Сесію не зараховано",
      "Виявлено ознаки використання ШІ під час тесту. Діють тимчасові обмеження — деталі у профілі.", "/profile/me");
  }
  if (badgesEarned.length > 0) {
    const names = badgesEarned.map((slug) => {
      const badge = badges.find((b) => b.slug === slug);
      return badge ? `${badge.emoji} ${badge.nameUa}` : slug;
    });
    await notifySafe(service, userId, "badge", badgesEarned.length > 1 ? "Нові бейджі!" : "Новий бейдж!", `Отримано: ${names.join(", ")}`, "/badges");
  }
  if (dailyChallenge.won) {
    await notifySafe(service, userId, "daily_challenge", "Щоденний виклик виконано",
      `+${dailyChallenge.xp} XP${dailyChallenge.first ? " — ти перший сьогодні!" : ""}`, "/challenges");
  }

  const { data: finalProfile, error: finalError } = await service
    .from("profiles")
    .select("username, display_name, avatar_url, total_xp, current_rank, current_streak, tests_completed, coin_balance")
    .eq("id", userId)
    .single();
  if (finalError) throw finalError;
  const coinBalance = Number(finalProfile.coin_balance ?? 0);
  const status = input.status;

  return {
    ok: true,
    result: {
      xp_earned: xpEarned,
      new_total_xp: finalProfile.total_xp,
      rank: finalProfile.current_rank,
      streak: finalProfile.current_streak,
      badges_earned: badgesEarned,
      daily_challenge: dailyChallenge,
      coins_earned: coinsEarned,
      new_coin_balance: coinBalance,
      level: getLevel(finalProfile.total_xp),
      integrity: {
        status,
        score: input.integrityScore,
        message: input.legacy
          ? "Стара версія розширення: сесію зараховано з половиною XP і без гривеньок. Онови розширення."
          : INTEGRITY_MESSAGES_UA[status],
        sanction_until: input.sanctionUntil
      },
      profile: { ...finalProfile, coin_balance: coinBalance },
      ...(input.legacy ? { legacy: true as const } : {})
    }
  };
}

async function completeDailyChallenge(
  service: ServiceClient,
  userId: string,
  sessionId: string,
  subjectId: number | null,
  scorePercent: number,
  now: Date
): Promise<{ won: boolean; xp: number; first: boolean }> {
  const none = { won: false, xp: 0, first: false };
  const today = kyivDateString(now);
  const { data: challenge, error } = await service
    .from("daily_challenges")
    .select("id, subject_id, min_score_percent, xp_reward, bonus_xp_for_first")
    .eq("date", today)
    .maybeSingle();
  if (error) throw error;
  if (!challenge) return none;
  if (challenge.subject_id !== null && challenge.subject_id !== subjectId) return none;
  if (scorePercent < Number(challenge.min_score_percent)) return none;

  const { data: existing, error: existingError } = await service
    .from("daily_challenge_completions")
    .select("id")
    .eq("challenge_id", challenge.id)
    .eq("user_id", userId)
    .maybeSingle();
  if (existingError) throw existingError;
  if (existing) return none;

  const { count: priorCount, error: countError } = await service
    .from("daily_challenge_completions")
    .select("id", { count: "exact", head: true })
    .eq("challenge_id", challenge.id);
  if (countError) throw countError;
  const isFirst = (priorCount ?? 0) === 0;
  const reward = challenge.xp_reward + (isFirst ? challenge.bonus_xp_for_first ?? 0 : 0);

  const { error: insertError } = await service.from("daily_challenge_completions").insert({
    challenge_id: challenge.id,
    user_id: userId,
    session_id: sessionId,
    score_percent: scorePercent,
    xp_earned: reward,
    rank_at_completion: (priorCount ?? 0) + 1
  });
  if (insertError) {
    if (insertError.code === "23505") return none;
    throw insertError;
  }

  const applied = (await rpcOrThrow(
    service.rpc("award_xp", { p_user_id: userId, p_amount: reward, p_reason: "daily_challenge", p_session_id: sessionId })
  )) ?? 0;
  return { won: true, xp: applied, first: isFirst };
}

// ---------------------------------------------------------------------------
// Legacy: hash-only submissions from the beta extension (no attempt_id).
// Accepted for this release with 50% XP, zero coins and review_status 'pending'.
// ---------------------------------------------------------------------------

export async function processLegacySubmission(
  service: ServiceClient,
  userId: string,
  payload: LegacySessionSubmission,
  now = new Date()
): Promise<SessionOutcome> {
  const plausibility = validateSessionPlausibility(payload);
  const hashOk = await verifySessionHash(payload.session_hash, {
    userId,
    sourceUrl: payload.source_url,
    score: payload.score,
    total: payload.total_questions,
    startedAt: payload.fingerprint.startedAt
  });
  const reasons = hashOk ? plausibility.reasons : [...plausibility.reasons, "session_hash_mismatch"];
  const accepted = plausibility.ok && hashOk;

  const [profile, sanction] = await Promise.all([loadProfile(service, userId), activeSanction(service, userId)]);
  if (!profile) return { ok: false, status: 404, error: "Профіль не знайдено" };
  if (profile.is_banned) return { ok: false, status: 403, error: "Акаунт заблоковано" };

  const { data: subject } = payload.subject_slug
    ? await service.from("subjects").select("id, slug").eq("slug", payload.subject_slug).maybeSingle()
    : { data: null };
  const testKey = parseTestKey(payload.source_url)?.key ?? null;
  const { count: repeatCount } = await service
    .from("test_sessions")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("source_url", payload.source_url)
    .gte("created_at", new Date(now.getTime() - REPEAT_WINDOW_MS).toISOString());

  const scorePercent = Number(((payload.score / payload.total_questions) * 100).toFixed(2));
  const breakdown = calculateXP(payload.score, payload.total_questions, payload.time_spent_seconds, profile.current_streak);
  const status: IntegrityVerdict["status"] = accepted ? "reduced" : "voided";
  const composed = composeXp({
    baseXp: breakdown.total,
    integrityStatus: status,
    integrityMultiplier: LEGACY_XP_MULTIPLIER,
    priorCompletions7d: repeatCount ?? 0,
    // Legacy is already "reduced", so composeXp would not halve again; apply the sanction halving here.
    hasActiveSanction: false
  });
  const xpToAward = sanction ? Math.floor(composed.xp * 0.5) : composed.xp;

  const { data: inserted, error: insertError } = await service
    .from("test_sessions")
    .insert({
      user_id: userId,
      subject_id: subject?.id ?? null,
      source_site: payload.source_site,
      source_url: payload.source_url,
      score: payload.score,
      total_questions: payload.total_questions,
      score_percent: scorePercent,
      time_spent_seconds: payload.time_spent_seconds,
      xp_earned: 0,
      streak_at_time: profile.current_streak,
      speed_bonus: breakdown.speedBonus,
      streak_bonus: Math.max(0, breakdown.total - breakdown.base - breakdown.speedBonus),
      session_hash: payload.session_hash,
      fingerprint: payload.fingerprint as unknown as Json,
      is_flagged: !accepted,
      review_status: "pending",
      xp_multiplier: accepted ? composed.multiplier : 0,
      integrity: {
        status,
        legacy: true,
        test_key: testKey,
        reasons: ["legacy_client", ...reasons],
        base_xp: breakdown.total
      } as unknown as Json
    })
    .select("id")
    .single();
  if (insertError) return { ok: false, status: 400, error: "Сесію вже було збережено або дані некоректні" };
  if (!accepted) return { ok: false, status: 400, error: "Сесію позначено як підозрілу", reasons };

  return applySideEffects(service, {
    userId,
    sessionId: inserted.id,
    now,
    profile,
    status,
    xpToAward,
    legacy: true,
    sanctioned: !!sanction,
    sanctionIssued: false,
    sanctionUntil: sanction?.expires_at ?? null,
    subjectId: subject?.id ?? null,
    subjectSlug: subject?.slug ?? null,
    scorePercent,
    totalQuestions: payload.total_questions,
    serverSeconds: payload.time_spent_seconds,
    minSeconds: defaultMinSeconds(payload.total_questions),
    integrityScore: 50
  });
}
