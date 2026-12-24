import { NextResponse } from "next/server";
import { pushTokenSchema } from "@nmt-arena/shared";
import { createServiceSupabase } from "@/lib/supabase/server";
import { getUserFromBearer } from "@/lib/auth/request";
import { jsonError, readJson, serverError, tooManyRequests } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

// Mobile app device registration for push notifications (Bearer auth only).
// A token belongs to one device, so re-registering moves it to the signed-in user.
export async function POST(request: Request) {
  try {
    const service = createServiceSupabase();
    const user = await getUserFromBearer(request, service);
    if (!user) return jsonError("Потрібна авторизація", 401);
    const limit = rateLimit(`push:register:${user.id}`, 20, 600);
    if (!limit.ok) return tooManyRequests(limit.retryAfterSeconds);
    const body = pushTokenSchema.safeParse(await readJson(request));
    if (!body.success) return jsonError("Некоректний токен", 400);
    const { error } = await service
      .from("push_tokens")
      .upsert({ token: body.data.token, platform: body.data.platform, user_id: user.id, last_seen_at: new Date().toISOString() }, { onConflict: "token" });
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (error) {
    return serverError("push/register", error);
  }
}

// Sign-out on the device: stop pushing to it.
export async function DELETE(request: Request) {
  try {
    const service = createServiceSupabase();
    const user = await getUserFromBearer(request, service);
    if (!user) return jsonError("Потрібна авторизація", 401);
    const body = pushTokenSchema.pick({ token: true }).safeParse(await readJson(request));
    if (!body.success) return jsonError("Некоректний токен", 400);
    const { error } = await service.from("push_tokens").delete().eq("token", body.data.token).eq("user_id", user.id);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (error) {
    return serverError("push/unregister", error);
  }
}
