import { NextResponse } from "next/server";
import { respondDuelSchema } from "@nmt-arena/shared";
import { z } from "zod";
import { createServerSupabase, createServiceSupabase } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";

// Opponent accepts (→ active, 24h to play) or declines a pending duel.
// Client table writes are revoked: the update runs with the service client, pinned to
// opponent_id = caller and status = pending.
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Потрібна авторизація" }, { status: 401 });

  if (!rateLimit(`duels:respond:${auth.user.id}`, 30, 60).ok) {
    return NextResponse.json({ error: "Забагато запитів" }, { status: 429 });
  }

  if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: "Некоректний ідентифікатор" }, { status: 400 });
  const body = respondDuelSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Некоректні дані" }, { status: 400 });

  const update =
    body.data.action === "accept"
      ? { status: "active", expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString() }
      : { status: "declined" };

  const { data: updated, error } = await createServiceSupabase()
    .from("duels")
    .update(update)
    .eq("id", id)
    .eq("opponent_id", auth.user.id)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();
  if (error) return NextResponse.json({ error: "Не вдалося оновити дуель" }, { status: 400 });
  if (!updated) return NextResponse.json({ error: "Дуель не знайдено або вже оброблено" }, { status: 404 });

  return NextResponse.json({ ok: true });
}
