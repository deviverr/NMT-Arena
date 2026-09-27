import { NextResponse } from "next/server";
import { z } from "zod";
import { logAdminAction, requireAdmin } from "@/lib/auth/request";
import { getSiteOrigin } from "@/lib/env";
import { isSameOriginRequest, jsonError, readJson, serverError } from "@/lib/http";
import { extendSupporterUntil } from "@/lib/kofi";

export const dynamic = "force-dynamic";

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("shadow_ban"), reason: z.string().max(300).optional() }),
  z.object({ action: z.literal("unshadow_ban") }),
  z.object({ action: z.literal("grant_supporter"), days: z.number().int().min(1).max(3650) }),
  z.object({ action: z.literal("make_admin") }),
  z.object({ action: z.literal("revoke_sanction"), sanction_id: z.string().uuid() })
]);

export async function POST(request: Request, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  try {
    const params = await paramsPromise;
    if (!isSameOriginRequest(request, [getSiteOrigin(), new URL(request.url).origin])) {
      return jsonError("Джерело запиту не дозволене", 403);
    }
    const ctx = await requireAdmin(request);
    if (ctx instanceof NextResponse) return ctx;
    const { service } = ctx;
    if (!z.string().uuid().safeParse(params.id).success) return jsonError("Некоректний ідентифікатор", 400);
    const body = bodySchema.safeParse(await readJson(request));
    if (!body.success) return jsonError("Некоректна дія", 400);
    const action = body.data;

    const { data: target, error } = await service
      .from("profiles")
      .select("id, supporter_until, shadow_banned, is_admin")
      .eq("id", params.id)
      .maybeSingle();
    if (error) throw error;
    if (!target) return jsonError("Користувача не знайдено", 404);

    const details: Record<string, unknown> = { ...action };
    const now = new Date().toISOString();

    switch (action.action) {
      case "shadow_ban": {
        const { error: e1 } = await service.from("profiles").update({ shadow_banned: true, updated_at: now }).eq("id", target.id);
        if (e1) throw e1;
        const { error: e2 } = await service.from("user_sanctions").insert({
          user_id: target.id,
          kind: "shadow_ban",
          reason: action.reason ?? "admin",
          created_by: ctx.adminId
        });
        if (e2) throw e2;
        break;
      }
      case "unshadow_ban": {
        const { error: e1 } = await service.from("profiles").update({ shadow_banned: false, updated_at: now }).eq("id", target.id);
        if (e1) throw e1;
        const { error: e2 } = await service
          .from("user_sanctions")
          .update({ revoked_at: now })
          .eq("user_id", target.id)
          .eq("kind", "shadow_ban")
          .is("revoked_at", null);
        if (e2) throw e2;
        break;
      }
      case "grant_supporter": {
        const until = extendSupporterUntil(target.supporter_until, action.days);
        const { error: e1 } = await service.from("profiles").update({ supporter_until: until, updated_at: now }).eq("id", target.id);
        if (e1) throw e1;
        details.supporter_until = until;
        break;
      }
      case "make_admin": {
        if (ctx.source !== "site") return jsonError("Лише адміністратор сайту може призначати адмінів", 403);
        const { error: e1 } = await service.from("profiles").update({ is_admin: true, updated_at: now }).eq("id", target.id);
        if (e1) throw e1;
        break;
      }
      case "revoke_sanction": {
        const { data: sanction, error: e1 } = await service
          .from("user_sanctions")
          .update({ revoked_at: now })
          .eq("id", action.sanction_id)
          .eq("user_id", target.id)
          .is("revoked_at", null)
          .select("id, kind, xp_penalty, session_id")
          .maybeSingle();
        if (e1) throw e1;
        if (!sanction) return jsonError("Активну санкцію не знайдено", 404);
        if (sanction.xp_penalty > 0) {
          const { data, error: e2 } = await service.rpc("award_xp", {
            p_user_id: target.id,
            p_amount: sanction.xp_penalty,
            p_reason: "penalty_reversal",
            p_session_id: sanction.session_id ?? undefined
          });
          if (e2) throw e2;
          details.xp_refunded = data ?? 0;
        }
        if (sanction.kind === "shadow_ban") {
          const { error: e3 } = await service.from("profiles").update({ shadow_banned: false, updated_at: now }).eq("id", target.id);
          if (e3) throw e3;
        }
        break;
      }
    }

    await logAdminAction(ctx, {
      action: action.action, targetUserId: target.id, details });
    return NextResponse.json({ ok: true, ...details });
  } catch (error) {
    return serverError("admin/users", error);
  }
}
