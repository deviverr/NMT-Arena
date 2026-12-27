import { NextResponse } from "next/server";
import { z } from "zod";
import { adminSpotSchema } from "@nmt-arena/shared";
import { getAdminActor, type AdminActor } from "@/lib/auth/admin";
import { spotImagePath } from "@/lib/spots";
import { createServiceSupabase, type ServiceClient } from "@/lib/supabase/server";

const COLUMNS = "id, title, body, cta, url, places, is_active, starts_at, ends_at, updated_at";
const patchSchema = z.object({ id: z.string().uuid(), is_active: z.boolean() });

async function audit(service: ServiceClient, actor: AdminActor, action: string, metadata: Record<string, string | boolean>) {
  await service
    .from("admin_audit_logs")
    .insert({ admin_id: actor.adminId, action, metadata: { ...metadata, source: actor.source, telegram_user_id: actor.telegramUserId ?? null } });
}

export async function GET(request: Request) {
  if (!(await getAdminActor(request))) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const service = createServiceSupabase();
  const [list, withImage] = await Promise.all([
    service.from("site_spots").select(COLUMNS).order("created_at", { ascending: false }).limit(100),
    service.from("site_spots").select("id").not("image", "is", null)
  ]);
  if (list.error || withImage.error) return NextResponse.json({ error: "Не вдалося завантажити банери" }, { status: 500 });
  const ids = new Set(withImage.data.map((row) => row.id));
  return NextResponse.json({ spots: list.data.map((row) => ({ ...row, image: ids.has(row.id) ? spotImagePath(row.id, row.updated_at) : null })) });
}

/** Creates a banner, or changes the one with the given id. The stored image stays when `image` is left out. */
export async function POST(request: Request) {
  const actor = await getAdminActor(request);
  if (!actor) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const body = adminSpotSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json({ error: body.error.issues[0]?.message ?? "Некоректні дані банера" }, { status: 400 });
  }
  const { id, ...values } = body.data;
  const service = createServiceSupabase();
  const { data, error } = id
    ? await service.from("site_spots").update({ ...values, updated_at: new Date().toISOString() }).eq("id", id).select("id").maybeSingle()
    : await service.from("site_spots").insert({ ...values, created_by: actor.adminId }).select("id").single();
  if (error) return NextResponse.json({ error: "Не вдалося зберегти банер" }, { status: 400 });
  if (!data) return NextResponse.json({ error: "Банер не знайдено" }, { status: 404 });
  await audit(service, actor, id ? "spot_update" : "spot_create", { id: data.id, title: values.title });
  return NextResponse.json({ id: data.id });
}

export async function PATCH(request: Request) {
  const actor = await getAdminActor(request);
  if (!actor) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const body = patchSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Некоректні дані" }, { status: 400 });
  const service = createServiceSupabase();
  const { data, error } = await service
    .from("site_spots")
    .update({ is_active: body.data.is_active, updated_at: new Date().toISOString() })
    .eq("id", body.data.id)
    .select("id")
    .maybeSingle();
  if (error) return NextResponse.json({ error: "Не вдалося змінити банер" }, { status: 400 });
  if (!data) return NextResponse.json({ error: "Банер не знайдено" }, { status: 404 });
  await audit(service, actor, "spot_toggle", body.data);
  return NextResponse.json({ ok: true });
}
