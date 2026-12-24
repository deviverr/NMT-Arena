import { NextResponse } from "next/server";
import { sessionSubmissionSchema } from "@nmt-arena/shared";
import { createServiceSupabase } from "@/lib/supabase/server";
import { getUserFromBearer } from "@/lib/auth/request";
import { ensureProfile } from "@/lib/auth/ensure-profile";
import { extensionPreflight, withExtensionCors } from "@/lib/cors";
import { jsonError, readJson, tooManyRequests } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { processSessionSubmission } from "@/lib/sessions";
import { capture, AnalyticsEvent } from "@/lib/analytics";

export const dynamic = "force-dynamic";

export const OPTIONS = extensionPreflight("POST");

export const POST = withExtensionCors("POST", async (request) => {
  const service = createServiceSupabase();
  const user = await getUserFromBearer(request, service);
  if (!user) return jsonError("Потрібна авторизація", 401);

  const limit = rateLimit(`sessions:${user.id}`, 20, 600);
  if (!limit.ok) return tooManyRequests(limit.retryAfterSeconds);

  const raw = await readJson(request);
  // Beta extensions sent a client-measured time and no attempt: nothing the server can check.
  if (!!raw && typeof raw === "object" && !("attempt_id" in raw)) {
    return jsonError("Онови розширення NMT Arena: ця версія більше не підтримується", 426);
  }
  const body = sessionSubmissionSchema.safeParse(raw);
  if (!body.success) return jsonError("Некоректні дані тесту", 400);

  // Auto-create profile if missing (e.g. email sign-ups that bypassed /callback).
  await ensureProfile(service, user).catch(() => null);

  const outcome = await processSessionSubmission(service, user.id, body.data);
  if (!outcome.ok) {
    return jsonError(outcome.error, outcome.status);
  }

  if (outcome.result.already) return NextResponse.json(outcome.result);
  void capture(AnalyticsEvent.sessionSubmitted, {
    distinctId: user.id,
    properties: {
      integrity: outcome.result.integrity.status,
      xp_earned: outcome.result.xp_earned,
      coins_earned: outcome.result.coins_earned,
      badges_earned: outcome.result.badges_earned.length
    }
  });
  return NextResponse.json(outcome.result);
});
