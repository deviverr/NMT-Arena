import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabase } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";

/** The owner replaces the invite code: the old one stops working. */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = z.string().uuid().safeParse((await params).id);
  const supabase = createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Потрібна авторизація" }, { status: 401 });
  if (!id.success) return NextResponse.json({ error: "Групу не знайдено" }, { status: 404 });
  if (!rateLimit(`groups:code:${auth.user.id}`, 10, 60).ok) {
    return NextResponse.json({ error: "Забагато запитів" }, { status: 429 });
  }

  const { data: code, error } = await supabase.rpc("rotate_group_invite_code", { p_group_id: id.data });
  if (error) return NextResponse.json({ error: "Не вдалося змінити код" }, { status: 400 });
  if (!code) return NextResponse.json({ error: "Код змінює лише власник групи" }, { status: 403 });
  return NextResponse.json({ invite_code: code });
}
