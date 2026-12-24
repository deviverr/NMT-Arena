import { NextResponse } from "next/server";
import { TERMS_VERSION, consentSchema, isAutoUsername, mayBeUnderConsentAge, usernameLike } from "@nmt-arena/shared";
import { createServiceSupabase } from "@/lib/supabase/server";
import { getRequestUser } from "@/lib/auth/request";
import { getSiteOrigin } from "@/lib/env";
import { isSameOriginRequest, jsonError, readJson, serverError, tooManyRequests } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    if (!isSameOriginRequest(request, [getSiteOrigin(), new URL(request.url).origin])) {
      return jsonError("Джерело запиту не дозволене", 403);
    }
    const user = await getRequestUser(request);
    if (!user) return jsonError("Потрібна авторизація", 401);
    const limit = rateLimit(`profile:consent:${user.id}`, 10, 600);
    if (!limit.ok) return tooManyRequests(limit.retryAfterSeconds);

    const body = consentSchema.safeParse(await readJson(request));
    if (!body.success) return jsonError("Некоректні дані згоди", 400);
    const { terms_version, birth_year, parental_consent, username } = body.data;
    if (terms_version !== TERMS_VERSION) return jsonError("Умови оновилися — онови сторінку", 409);
    if (birth_year > new Date().getUTCFullYear() - 8) return jsonError("Некоректний рік народження", 400);
    const needsParent = mayBeUnderConsentAge(birth_year);
    if (needsParent && !parental_consent) {
      return jsonError("Користувачам до 14 років потрібна згода батьків або опікунів", 400);
    }

    const acceptedAt = new Date().toISOString();
    const service = createServiceSupabase();
    let rename: { username?: string; display_name?: string } = {};
    if (username) {
      const { data: current, error: readError } = await service.from("profiles").select("username, display_name").eq("id", user.id).single();
      if (readError) throw readError;
      // Only an automatic name can be replaced; a chosen one stays.
      if (isAutoUsername(current.username)) {
        const { data: taken, error: takenError } = await service
          .from("profiles")
          .select("id")
          .ilike("username", usernameLike(username))
          .neq("id", user.id)
          .limit(1);
        if (takenError) throw takenError;
        if (taken.length > 0) return jsonError("Цей нік уже зайнятий", 409);
        rename = { username, ...(current.display_name === current.username ? { display_name: username } : {}) };
      }
    }
    const { error } = await service
      .from("profiles")
      .update({
        terms_version,
        terms_accepted_at: acceptedAt,
        birth_year,
        parental_consent: needsParent ? parental_consent : false,
        ...rename,
        updated_at: acceptedAt
      })
      .eq("id", user.id);
    if (error?.code === "23505") return jsonError("Цей нік уже зайнятий", 409);
    if (error) throw error;
    return NextResponse.json({ ok: true, terms_accepted_at: acceptedAt });
  } catch (error) {
    return serverError("profile/consent", error);
  }
}
