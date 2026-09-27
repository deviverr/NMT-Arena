import { NextResponse } from "next/server";
import { joinGroupSchema } from "@nmt-arena/shared";
import { createServerSupabase } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";

type JoinResult = { status: "joined" | "pending" | "already_member" | "already_requested" | "not_found"; group_id?: string };

export async function POST(request: Request) {
  const supabase = createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Потрібна авторизація" }, { status: 401 });

  if (!rateLimit(`groups:join:${auth.user.id}`, 10, 60).ok) {
    return NextResponse.json({ error: "Забагато запитів" }, { status: 429 });
  }

  const body = joinGroupSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Некоректний код запрошення" }, { status: 400 });

  // join_group_by_code honours join_mode; caller = auth.uid().
  const { data, error } = await supabase.rpc("join_group_by_code", { p_code: body.data.invite_code });
  if (error) return NextResponse.json({ error: "Не вдалося приєднатися" }, { status: 400 });
  const result = data as unknown as JoinResult;
  switch (result.status) {
    case "not_found":
      return NextResponse.json({ error: "Групу не знайдено" }, { status: 404 });
    case "already_member":
      return NextResponse.json({ error: "Ви вже учасник цієї групи" }, { status: 400 });
    case "already_requested":
      return NextResponse.json({ error: "Запит вже надіслано" }, { status: 400 });
    case "pending":
      return NextResponse.json({ id: result.group_id, pending: true });
    default:
      return NextResponse.json({ id: result.group_id });
  }
}
