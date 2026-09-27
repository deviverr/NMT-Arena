import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Потрібна авторизація" }, { status: 401 });

  const { error } = await supabase.from("group_members").delete().eq("group_id", id).eq("user_id", auth.user.id);
  if (error) return NextResponse.json({ error: "Не вдалося вийти з групи" }, { status: 400 });
  return NextResponse.json({ ok: true });
}
