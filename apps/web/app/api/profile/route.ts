import { NextResponse } from "next/server";
import { accountDeleteSchema, profileSettingsUpdateSchema } from "@nmt-arena/shared";
import { createServiceSupabase } from "@/lib/supabase/server";
import { getCookieUser, getBearerToken, getRequestUser } from "@/lib/auth/request";
import { getSiteOrigin } from "@/lib/env";
import { isSameOriginRequest, jsonError, readJson, serverError, tooManyRequests } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

function sameOrigin(request: Request) {
  return isSameOriginRequest(request, [getSiteOrigin(), new URL(request.url).origin]);
}

export async function PATCH(request: Request) {
  try {
    if (!sameOrigin(request)) return jsonError("Джерело запиту не дозволене", 403);
    const user = await getRequestUser(request);
    if (!user) return jsonError("Потрібна авторизація", 401);
    const limit = rateLimit(`profile:update:${user.id}`, 15, 60);
    if (!limit.ok) return tooManyRequests(limit.retryAfterSeconds);

    const body = profileSettingsUpdateSchema.safeParse(await readJson(request));
    if (!body.success) {
      return NextResponse.json({ error: "Некоректні дані", details: body.error.flatten() }, { status: 400 });
    }
    // Server-side write of zod-whitelisted columns only (client table access is revoked).
    const { error } = await createServiceSupabase()
      .from("profiles")
      .update({ ...body.data, updated_at: new Date().toISOString() })
      .eq("id", user.id);
    if (error) return jsonError("Не вдалося зберегти профіль", 400);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return serverError("profile/update", error);
  }
}

/** Permanently deletes the account. Body: { confirm: "<username>" }. */
export async function DELETE(request: Request) {
  try {
    if (!sameOrigin(request)) return jsonError("Джерело запиту не дозволене", 403);
    const user = await getRequestUser(request);
    if (!user) return jsonError("Потрібна авторизація", 401);
    const limit = rateLimit(`profile:delete:${user.id}`, 3, 3600);
    if (!limit.ok) return tooManyRequests(limit.retryAfterSeconds);

    const body = accountDeleteSchema.safeParse(await readJson(request));
    if (!body.success) return jsonError("Підтверди видалення, ввівши свій нікнейм", 400);

    const service = createServiceSupabase();
    const { data: profile, error: pError } = await service.from("profiles").select("username").eq("id", user.id).maybeSingle();
    if (pError) throw pError;
    if (profile && profile.username.toLowerCase() !== body.data.confirm.trim().toLowerCase()) {
      return jsonError("Нікнейм не збігається", 400);
    }

    const { error } = await service.auth.admin.deleteUser(user.id);
    if (error) throw error;
    // The site also drops its cookie session; the app discards its tokens itself.
    if (!getBearerToken(request)) {
      const { supabase } = await getCookieUser();
      await supabase.auth.signOut().catch(() => undefined);
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return serverError("profile/delete", error);
  }
}
