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
  type IntegrityVerdict,
  type SessionResult,
  type SessionSubmission
} from "@nmt-arena/shared";
import type { Json } from "@nmt-arena/supabase";
import type { ServiceClient } from "@/lib/supabase/server";
import { awardBadges } from "@/lib/badges";
import { sendPush } from "@/lib/push";
import { kyivDateString } from "@/lib/kyiv";
import { composeXp, defaultMinSeconds, effectiveStreak, fitsInTime, isStatisticalOutlier } from "@/lib/xp-rules";

export const ATTEMPT_MAX_AGE_MS = 6 * 60 * 60 * 1000;
export const ATTEMPT_REUSE_MS = 3 * 60 * 60 * 1000;
const REPEAT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const SANCTION_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

const OVERLAP_MESSAGE_UA = "Кілька тестів ішли одночасно, тому цей результат не зараховано. Проходь тести по одному.";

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
};

export type SessionOutcome =
  | { ok: true; result: SessionResponse }
  | { ok: false; status: number; error: string };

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
  extra: { questionCountMismatch: boolean; questionCountVerified: boolean; statisticalOutlier: boolean; overlapping?: boolean }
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
  if (extra.overlapping) {
    // Not counted, but no sanction: two browser tabs are not proof of cheating.
    reasons.push("overlapping_attempts");
    review = true;
    adjusted = { ...adjusted, status: "voided", multiplier: 0 };
  }
  return { verdict: { ...adjusted, reasons, review }, reasons, review };
}

/**
 * Coins (гривеньки) policy: beta's formula on the XP actually awarded, but only for
 * accepted sessions (not voided) of users without an active/new sanction
 * and not shadow-banned.
 */
export function coinsForSession(input: {
  xpAwarded: number;
  status: IntegrityVerdict["status"];
  sanctioned: boolean;
  shadowBanned: boolean;
}): number {
  if (input.sanctioned || input.shadowBanned || input.status === "voided") return 0;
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
  last_active_date: string | null;
  streak_freezes: number;
  tests_completed: number;
  shadow_banned: boolean;
  is_banned: boolean;
};

async function loadProfile(service: ServiceClient, userId: string): Promise<ProfileRow | null> {
  const { data, error } = await service
    .from("profiles")
    .select("id, total_xp, current_rank, current_streak, last_active_date, streak_freezes, tests_completed, shadow_banned, is_banned")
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
// Attempt-based submissions (extension >= 1.0, mobile app)
// ---------------------------------------------------------------------------

/**
 * One submission per user at a time (single web instance): attempts sent in parallel would
 * otherwise not see each other in the overlap check.
 */
const inFlight = new Map<string, Promise<unknown>>();
export async function serialPerUser<T>(userId: string, task: () => Promise<T>): Promise<T> {
  const run = (inFlight.get(userId) ?? Promise.resolve()).then(task, task);
  const settled = run.catch(() => undefined);
  inFlight.set(userId, settled);
  try {
    return await run;
  } finally {
    if (inFlight.get(userId) === settled) inFlight.delete(userId);
  }
}

export function processSessionSubmission(
  service: ServiceClient,
  userId: string,
  payload: SessionSubmission,
  now?: Date
): Promise<SessionOutcome> {
  return serialPerUser(userId, () => processOne(service, userId, payload, now));
}

async function processOne(
  service: ServiceClient,
  userId: string,
  payload: SessionSubmission,
  now = new Date()
): Promise<SessionOutcome> {
  // 1. Attempt must exist and belong to the user.
  const { data: attempt, error: attemptError } = await service
    .from("test_attempts")
    .select("id, user_id, test_key, started_at, consumed_at, session_id")
    .eq("id", payload.attempt_id)
    .eq("user_id", userId)
    .maybeSingle();
  if (attemptError) throw attemptError;
  if (!attempt) return { ok: false, status: 404, error: "Спробу не знайдено. Почни тест заново." };
  // A retry after a lost response gets the saved result, so nothing looks lost to the student.
  if (attempt.consumed_at && attempt.session_id) return savedResult(service, userId, attempt.session_id);
  if (attempt.consumed_at) return { ok: false, status: 409, error: "Цю спробу вже обробляємо." };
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
  if (!consumed) return { ok: false, status: 409, error: "Цю спробу вже обробляємо." };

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

  // 3. Question count. Only a verified test has a trusted count; otherwise the count comes from
  // this submission and a disagreement with other students' reports just asks for a review.
  const dynamic = isDynamicTestKey(testKey);
  const questionCountMismatch = !dynamic && test.question_count !== null && test.question_count !== payload.total_questions;
  const totalQuestions = !dynamic && test.verified && test.question_count ? test.question_count : payload.total_questions;
  const minSeconds = dynamic
    ? dynamicMinSeconds(totalQuestions)
    : test.verified
      ? test.min_seconds
      : defaultMinSeconds(totalQuestions);
  const score = Math.min(payload.score, totalQuestions);
  const scorePercent = Number(((score / totalQuestions) * 100).toFixed(2));

  // 4. Integrity.
  const baseVerdict = scoreIntegrity(payload.signals, {
    totalQuestions,
    serverSeconds,
    minSeconds,
    scorePercent
  });
  const statRow = Array.isArray(stats) ? stats[0] : undefined;
  const statisticalOutlier = isStatisticalOutlier({
    priorSessions: Number(statRow?.sessions ?? 0),
    medianSeconds: Number(statRow?.median_seconds ?? 0),
    scorePercent,
    serverSeconds
  });
  const overlapping = await overlapsOtherTests(service, userId, startedAt, now, minSeconds);
  const { verdict, reasons, review } = finalizeVerdict(baseVerdict, {
    questionCountMismatch,
    questionCountVerified: test.verified,
    statisticalOutlier,
    overlapping
  });

  // 5. XP composition.
  const streak = effectiveStreak(profile, kyivDateString(now));
  const breakdown = calculateXP(score, totalQuestions, serverSeconds, streak);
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
      streak_at_time: streak,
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
    sanctioned: sanctionIssued || !!sanction,
    sanctionIssued,
    sanctionUntil,
    subjectId,
    subjectSlug,
    scorePercent,
    totalQuestions,
    serverSeconds,
    minSeconds,
    integrityScore: verdict.score,
    overlapping
  });
}

/**
 * Several attempts can run at once, but the tests must fit into the time that really passed:
 * otherwise one 20-minute wait would count for every test opened at its start.
 */
async function overlapsOtherTests(service: ServiceClient, userId: string, startedAt: Date, now: Date, minSeconds: number) {
  const { data, error } = await service
    .from("test_sessions")
    .select("total_questions, time_spent_seconds, created_at")
    .eq("user_id", userId)
    .gt("xp_multiplier", 0)
    .gt("created_at", startedAt.toISOString())
    .limit(200);
  if (error) throw error;
  return !fitsInTime({
    startedAt,
    now,
    minSeconds,
    others: (data ?? []).map((row) => ({
      startedAt: new Date(new Date(row.created_at ?? now).getTime() - row.time_spent_seconds * 1000),
      minSeconds: defaultMinSeconds(row.total_questions)
    }))
  });
}

/** The response of an already stored session, rebuilt for a client that retries. */
async function savedResult(service: ServiceClient, userId: string, sessionId: string): Promise<SessionOutcome> {
  const [session, profile, coins, sanctions, challenge] = await Promise.all([
    service.from("test_sessions").select("xp_earned, integrity, integrity_score, created_at").eq("id", sessionId).eq("user_id", userId).single(),
    service
      .from("profiles")
      .select("username, display_name, avatar_url, total_xp, current_rank, current_streak, tests_completed, coin_balance")
      .eq("id", userId)
      .single(),
    service.from("coin_events").select("amount").eq("session_id", sessionId).eq("reason", "test_bonus"),
    service.from("user_sanctions").select("expires_at").eq("session_id", sessionId).is("revoked_at", null).limit(1),
    service.from("daily_challenge_completions").select("xp_earned, rank_at_completion").eq("session_id", sessionId).maybeSingle()
  ]);
  for (const result of [session, profile, coins, sanctions, challenge]) if (result.error) throw result.error;
  const saved = (session.data!.integrity ?? {}) as { status?: IntegrityVerdict["status"]; reasons?: string[] };
  const status = saved.status ?? "clean";
  const coinBalance = Number(profile.data!.coin_balance ?? 0);
  return {
    ok: true,
    result: {
      already: true,
      xp_earned: session.data!.xp_earned,
      new_total_xp: profile.data!.total_xp,
      rank: profile.data!.current_rank,
      streak: profile.data!.current_streak,
      badges_earned: [],
      daily_challenge: { won: !!challenge.data, xp: challenge.data?.xp_earned ?? 0, first: challenge.data?.rank_at_completion === 1 },
      coins_earned: (coins.data ?? []).reduce((sum, row) => sum + Number(row.amount), 0),
      new_coin_balance: coinBalance,
      level: getLevel(profile.data!.total_xp),
      integrity: {
        status,
        score: Math.round(Number(session.data!.integrity_score ?? 0)),
        message: saved.reasons?.includes("overlapping_attempts") ? OVERLAP_MESSAGE_UA : INTEGRITY_MESSAGES_UA[status],
        sanction_until: sanctions.data?.[0]?.expires_at ?? null
      },
      profile: { ...profile.data!, coin_balance: coinBalance }
    }
  };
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
  overlapping: boolean;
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

    // 7. Daily challenge
    dailyChallenge = await completeDailyChallenge(service, userId, sessionId, input.subjectId, input.scorePercent, now);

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
        message: input.overlapping ? OVERLAP_MESSAGE_UA : INTEGRITY_MESSAGES_UA[status],
        sanction_until: input.sanctionUntil
      },
      profile: { ...finalProfile, coin_balance: coinBalance }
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
