import { NextResponse } from "next/server";
import { adminSeasonActionSchema, adminSeasonSchema } from "@nmt-arena/shared";
import { getAdminActor } from "@/lib/auth/admin";
import { createServiceSupabase } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const actor = await getAdminActor(request);
  if (!actor) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const service = createServiceSupabase();
  const { data, error } = await service.from("seasons").select("*").order("starts_at", { ascending: false }).limit(100);
  if (error) return NextResponse.json({ error: "Не вдалося завантажити сезони" }, { status: 500 });
  return NextResponse.json({ seasons: data ?? [] });
}

export async function POST(request: Request) {
  const actor = await getAdminActor(request);
  if (!actor) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const json = await request.json().catch(() => null);
  const actionBody = adminSeasonActionSchema.safeParse(json);
  const service = createServiceSupabase();

  if (actionBody.success) {
    const updates =
      actionBody.data.action === "activate"
        ? { status: "active", is_active: true, ended_at: null, archived_at: null }
        : actionBody.data.action === "end"
          ? { status: "ended", is_active: false, ended_at: new Date().toISOString() }
          : { status: "archived", is_active: false, archived_at: new Date().toISOString() };
    const { error } = await service.from("seasons").update(updates).eq("id", actionBody.data.season_id);
    if (error) return NextResponse.json({ error: "Не вдалося оновити сезон" }, { status: 400 });
    await service.from("admin_audit_logs").insert({ admin_id: actor.adminId, action: `season_${actionBody.data.action}`, metadata: { season_id: actionBody.data.season_id, source: actor.source, telegram_user_id: actor.telegramUserId ?? null } });
    return NextResponse.json({ ok: true });
  }

  const body = adminSeasonSchema.safeParse(json);
  if (!body.success) return NextResponse.json({ error: "Некоректні дані сезону", details: body.error.flatten() }, { status: 400 });

  const { data, error } = await service
    .from("seasons")
    .upsert({
      ...body.data,
      premium_price_coins: body.data.premium_price_coins ?? null,
      is_active: body.data.status === "active"
    }, { onConflict: "slug" })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: "Не вдалося зберегти сезон" }, { status: 400 });
  await service.from("admin_audit_logs").insert({ admin_id: actor.adminId, action: "season_upsert", metadata: { slug: body.data.slug, source: actor.source, telegram_user_id: actor.telegramUserId ?? null } });
  return NextResponse.json({ season: data });
}
