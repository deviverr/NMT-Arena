import { NextResponse } from "next/server";
import { createGroupSchema } from "@nmt-arena/shared";
import { createServerSupabase } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";

export async function POST(request: Request) {
  const supabase = createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Потрібна авторизація" }, { status: 401 });

  if (!rateLimit(`groups:create:${auth.user.id}`, 5, 60).ok) {
    return NextResponse.json({ error: "Забагато запитів" }, { status: 429 });
  }

  const body = createGroupSchema.safeParse(await request.json());
  if (!body.success) return NextResponse.json({ error: "Некоректні дані" }, { status: 400 });

  const { data: group, error } = await supabase
    .from("groups")
    .insert({
      name: body.data.name,
      description: body.data.description ?? null,
      group_type: body.data.group_type,
      privacy: body.data.privacy,
      join_mode: body.data.join_mode,
      owner_id: auth.user.id
    })
    .select("id")
    .single();
  if (error || !group) return NextResponse.json({ error: "Не вдалося створити групу" }, { status: 400 });

  await supabase.from("group_members").insert({ group_id: group.id, user_id: auth.user.id, role: "owner" });
  // The code is readable by members only, so ask for it after joining as the owner.
  const { data: inviteCode } = await supabase.rpc("group_invite_code", { p_group_id: group.id });

  return NextResponse.json({ id: group.id, invite_code: inviteCode ?? null });
}
