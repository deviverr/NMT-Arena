import { NextResponse } from "next/server";
import { adminPromoCodeSchema } from "@nmt-arena/shared";
import { getAdminActor } from "@/lib/auth/admin";
import { createServiceSupabase } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const actor = await getAdminActor(request);
  if (!actor) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const service = createServiceSupabase();
  const { data, error } = await service
    .from("promo_codes")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) return NextResponse.json({ error: "Не вдалося завантажити промокоди" }, { status: 500 });
  return NextResponse.json({ promo_codes: data ?? [] });
}

export async function POST(request: Request) {
  const actor = await getAdminActor(request);
  if (!actor) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const body = adminPromoCodeSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Некоректні дані промокоду", details: body.error.flatten() }, { status: 400 });

  const service = createServiceSupabase();
  const payload = {
    ...body.data,
    description: body.data.description ?? null,
    max_redemptions: body.data.max_redemptions ?? null,
    starts_at: body.data.starts_at ?? new Date().toISOString(),
    expires_at: body.data.expires_at ?? null,
    created_by: actor.adminId
  };
  const { data, error } = await service
    .from("promo_codes")
    .upsert(payload, { onConflict: "code" })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: "Не вдалося зберегти промокод" }, { status: 400 });
  await service.from("admin_audit_logs").insert({ admin_id: actor.adminId, action: "promo_code_upsert", metadata: { code: body.data.code, source: actor.source, telegram_user_id: actor.telegramUserId ?? null } });
  return NextResponse.json({ promo_code: data });
}
