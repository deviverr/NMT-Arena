import { NextResponse } from "next/server";
import { z } from "zod";
import { friendRespondSchema } from "@nmt-arena/shared";
import { createServerSupabase } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { notify } from "@/lib/notify";

const idSchema = z.string().uuid();

async function authed() {
  const supabase = createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  return { supabase, user: auth.user };
}

// Accept or decline an incoming request. Declining deletes the row so either side can ask
// again later (one row per pair, see public.request_friend()).
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await authed();
  if (!user) return NextResponse.json({ error: "Потрібна авторизація" }, { status: 401 });
  if (!idSchema.safeParse(id).success) return NextResponse.json({ error: "Запит не знайдено" }, { status: 404 });

  if (!rateLimit(`friends:respond:${user.id}`, 30, 60).ok) {
    return NextResponse.json({ error: "Забагато запитів" }, { status: 429 });
  }

  const body = friendRespondSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Некоректна дія" }, { status: 400 });

  if (body.data.action === "accept") {
    const { data, error } = await supabase
      .from("friends")
      .update({ status: "accepted" })
      .eq("id", id)
      .eq("addressee_id", user.id)
      .eq("status", "pending")
      .select("requester_id")
      .maybeSingle();
    if (error) return NextResponse.json({ error: "Не вдалося прийняти запит" }, { status: 400 });
    if (!data) return NextResponse.json({ error: "Запит не знайдено або вже оброблено" }, { status: 404 });
    const { data: me } = await supabase.from("profiles").select("username").eq("id", user.id).single();
    await notify({ userId: data.requester_id, type: "friend_accepted", title: "Новий друг", body: `@${me?.username ?? "хтось"} прийняв ваш запит у друзі`, link: `/profile/${me?.username ?? ""}` });
    return NextResponse.json({ ok: true, status: "accepted" });
  }

  const { data, error } = await supabase
    .from("friends")
    .delete()
    .eq("id", id)
    .eq("addressee_id", user.id)
    .eq("status", "pending")
    .select("id");
  if (error) return NextResponse.json({ error: "Не вдалося відхилити запит" }, { status: 400 });
  if (!data?.length) return NextResponse.json({ error: "Запит не знайдено або вже оброблено" }, { status: 404 });
  return NextResponse.json({ ok: true, status: "declined" });
}

// Remove a friend or cancel an outgoing request (either participant).
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await authed();
  if (!user) return NextResponse.json({ error: "Потрібна авторизація" }, { status: 401 });
  if (!idSchema.safeParse(id).success) return NextResponse.json({ error: "Запис не знайдено" }, { status: 404 });

  if (!rateLimit(`friends:respond:${user.id}`, 30, 60).ok) {
    return NextResponse.json({ error: "Забагато запитів" }, { status: 429 });
  }

  const { data, error } = await supabase
    .from("friends")
    .delete()
    .eq("id", id)
    .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`)
    .select("id");
  if (error) return NextResponse.json({ error: "Не вдалося видалити" }, { status: 400 });
  if (!data?.length) return NextResponse.json({ error: "Запис не знайдено" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
