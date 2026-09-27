import { NextResponse } from "next/server";
import { z } from "zod";
import { logAdminAction, requireAdmin } from "@/lib/auth/request";
import { serverError } from "@/lib/http";

const moderateSchema = z.object({
  action: z.enum(["clear_flag", "ban", "unban"]),
  session_id: z.string().uuid().optional(),
  user_id: z.string().uuid().optional()
});

// Admin-only moderation: clear a flagged session, ban or unban a user. Audited.
export async function POST(request: Request) {
  try {
    const ctx = await requireAdmin(request);
    if (ctx instanceof NextResponse) return ctx;
    const { service } = ctx;

    const body = moderateSchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return NextResponse.json({ error: "Некоректні дані" }, { status: 400 });

    if (body.data.action === "clear_flag") {
      if (!body.data.session_id) return NextResponse.json({ error: "session_id обовʼязковий" }, { status: 400 });
      const { error } = await service.from("test_sessions").update({ is_flagged: false }).eq("id", body.data.session_id);
      if (error) throw error;
    } else {
      if (!body.data.user_id) return NextResponse.json({ error: "user_id обовʼязковий" }, { status: 400 });
      const { error } = await service.from("profiles").update({ is_banned: body.data.action === "ban" }).eq("id", body.data.user_id);
      if (error) throw error;
    }
    await logAdminAction(ctx, {
      action: `moderate_${body.data.action}`,
      targetUserId: body.data.user_id ?? null,
      targetSessionId: body.data.session_id ?? null
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return serverError("admin/moderate", error);
  }
}
