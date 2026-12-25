import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabase } from "@/lib/supabase/server";

const bodySchema = z.object({ user_id: z.string().uuid() });

/** The owner removes a member. The database checks the owner and changes the invite code. */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = z.string().uuid().safeParse((await params).id);
  const supabase = createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Потрібна авторизація" }, { status: 401 });
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!id.success || !body.success || body.data.user_id === auth.user.id) {
    return NextResponse.json({ error: "Некоректні дані" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("group_members")
    .delete()
    .eq("group_id", id.data)
    .eq("user_id", body.data.user_id)
    .select("user_id");
  if (error) return NextResponse.json({ error: "Не вдалося вилучити учасника" }, { status: 400 });
  if (!data?.length) return NextResponse.json({ error: "Учасника не знайдено" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
