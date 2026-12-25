import { NextResponse } from "next/server";
import { groupJoinRequestRespondSchema, groupJoinRequestWithdrawSchema } from "@nmt-arena/shared";
import { createServerSupabase } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";

export async function PATCH(request: Request) {
  const supabase = createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Потрібна авторизація" }, { status: 401 });
  if (!rateLimit(`groups:requests:${auth.user.id}`, 30, 60).ok) {
    return NextResponse.json({ error: "Забагато запитів" }, { status: 429 });
  }

  const body = groupJoinRequestRespondSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Некоректні дані" }, { status: 400 });

  // Ownership (owner or group admin) is checked inside the RPC.
  const { data, error } = await supabase.rpc("respond_group_join_request", {
    p_request_id: body.data.request_id,
    p_action: body.data.action
  });
  if (error) return NextResponse.json({ error: "Не вдалося обробити запит" }, { status: 400 });
  const status = (data as unknown as { status?: string } | null)?.status;
  if (status === "not_found") return NextResponse.json({ error: "Запит не знайдено" }, { status: 404 });
  if (status === "forbidden") return NextResponse.json({ error: "Немає доступу" }, { status: 403 });
  if (status === "not_pending") return NextResponse.json({ error: "Цю заявку вже закрито" }, { status: 409 });
  return NextResponse.json({ ok: true });
}

/** A pupil takes back the own request. */
export async function DELETE(request: Request) {
  const supabase = createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Потрібна авторизація" }, { status: 401 });

  const body = groupJoinRequestWithdrawSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Некоректні дані" }, { status: 400 });

  const { data: withdrawn, error } = await supabase.rpc("withdraw_group_join_request", { p_request_id: body.data.request_id });
  if (error) return NextResponse.json({ error: "Не вдалося скасувати заявку" }, { status: 400 });
  if (!withdrawn) return NextResponse.json({ error: "Цю заявку вже закрито" }, { status: 409 });
  return NextResponse.json({ ok: true });
}
