import { NextResponse } from "next/server";
import { legacySessionSubmissionSchema, sessionSubmissionSchema } from "@nmt-arena/shared";
import { createServiceSupabase } from "@/lib/supabase/server";
import { getUserFromBearer } from "@/lib/auth/request";
import { ensureProfile } from "@/lib/auth/ensure-profile";
import { extensionPreflight, withExtensionCors } from "@/lib/cors";
import { jsonError, readJson, tooManyRequests } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { processLegacySubmission, processSessionSubmission } from "@/lib/sessions";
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
  const isV2 = !!raw && typeof raw === "object" && "attempt_id" in raw;

  // Auto-create profile if missing (e.g. email sign-ups that bypassed /callback).
  await ensureProfile(service, user).catch(() => null);

  let outcome;
  if (isV2) {
    const body = sessionSubmissionSchema.safeParse(raw);
    if (!body.success) return jsonError("Некоректні дані тесту", 400);
    outcome = await processSessionSubmission(service, user.id, body.data);
  } else {
    const body = legacySessionSubmissionSchema.safeParse(raw);
    if (!body.success) return jsonError("Некоректні дані тесту", 400);
    outcome = await processLegacySubmission(service, user.id, body.data);
  }
  if (!outcome.ok) {
    return NextResponse.json(
      { error: outcome.error, ...(outcome.reasons ? { reasons: outcome.reasons } : {}) },
      { status: outcome.status }
    );
  }

  void capture(AnalyticsEvent.sessionSubmitted, {
    distinctId: user.id,
    properties: {
      client: isV2 ? "v2" : "legacy",
      integrity: outcome.result.integrity.status,
      xp_earned: outcome.result.xp_earned,
      coins_earned: outcome.result.coins_earned,
      badges_earned: outcome.result.badges_earned.length
    }
  });
  return NextResponse.json(outcome.result);
});
