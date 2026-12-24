import { NextResponse } from "next/server";
import { ZNO_SECTION_TO_SUBJECT, attemptStartSchema, isDynamicTestKey, parseTestKey, type AttemptStartResponse } from "@nmt-arena/shared";
import { createServiceSupabase } from "@/lib/supabase/server";
import { ensureProfile } from "@/lib/auth/ensure-profile";
import { getUserFromBearer } from "@/lib/auth/request";
import { extensionPreflight, withExtensionCors } from "@/lib/cors";
import { jsonError, readJson, tooManyRequests } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { ATTEMPT_REUSE_MS } from "@/lib/sessions";

export const dynamic = "force-dynamic";

export const OPTIONS = extensionPreflight("POST");

export const POST = withExtensionCors("POST", async (request) => {
  const service = createServiceSupabase();
  const user = await getUserFromBearer(request, service);
  if (!user) return jsonError("Потрібна авторизація", 401);

  const limit = rateLimit(`attempts:start:${user.id}`, 30, 600);
  if (!limit.ok) return tooManyRequests(limit.retryAfterSeconds);

  const body = attemptStartSchema.safeParse(await readJson(request));
  if (!body.success) return jsonError("Некоректні дані спроби", 400);
  const parsed = parseTestKey(body.data.test_url);
  if (!parsed) return jsonError("Це не тест zno.osvita.ua", 400);

  // Age and parental consent are asked on /welcome; without them nothing is recorded or published.
  await ensureProfile(service, user);
  const { data: profile, error: profileError } = await service.from("profiles").select("terms_accepted_at").eq("id", user.id).single();
  if (profileError) throw profileError;
  if (!profile.terms_accepted_at) return jsonError("Прийми правила на nmt-arena.fun/welcome, щоб результати зараховувались", 403);

  const subjectSlug = ZNO_SECTION_TO_SUBJECT[parsed.section] ?? null;
  let subjectId: number | null = null;
  if (subjectSlug) {
    const { data, error } = await service.from("subjects").select("id").eq("slug", subjectSlug).maybeSingle();
    if (error) throw error;
    subjectId = data?.id ?? null;
  }

  const { error: registerError } = await service.rpc("observe_test", {
    p_user_id: user.id,
    p_key: parsed.key,
    p_subject_id: subjectId as number,
    // Topic / list tests have no fixed question set: never pin a count in the registry.
    p_question_count: (isDynamicTestKey(parsed.key) ? null : body.data.question_count ?? null) as number,
    p_title: (body.data.title ?? null) as string
  });
  if (registerError) throw registerError;

  // Idempotent restart: reuse a recent unconsumed attempt (timer keeps running).
  const { data: existing, error: existingError } = await service
    .from("test_attempts")
    .select("id, test_key, started_at")
    .eq("user_id", user.id)
    .eq("test_key", parsed.key)
    .is("consumed_at", null)
    .gte("started_at", new Date(Date.now() - ATTEMPT_REUSE_MS).toISOString())
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (existingError) throw existingError;

  let attempt = existing;
  if (!attempt) {
    const { data, error } = await service
      .from("test_attempts")
      .insert({
        user_id: user.id,
        test_key: parsed.key,
        client_version: body.data.client_version ?? null,
        browser: body.data.browser ?? null,
        fair_play: body.data.fair_play
      })
      .select("id, test_key, started_at")
      .single();
    if (error) throw error;
    attempt = data;
  }

  const response: AttemptStartResponse = {
    attempt_id: attempt.id,
    test_key: attempt.test_key,
    started_at: attempt.started_at
  };
  return NextResponse.json(response);
});
