import { NextResponse } from "next/server";
import { leaderboardQuerySchema } from "@nmt-arena/shared";
import { leaderboardColumns } from "@/lib/leaderboard";
import { createServerSupabase } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const parsed = leaderboardQuerySchema.safeParse(Object.fromEntries(url.searchParams));
  if (!parsed.success) return NextResponse.json({ error: "Некоректні параметри" }, { status: 400 });
  const query = parsed.data;
  const supabase = createServerSupabase();
  const { data, error } = await supabase.from("leaderboard_global").select(leaderboardColumns).limit(query.limit);
  if (error) return NextResponse.json({ error: "Не вдалося завантажити лідерборд" }, { status: 500 });
  return NextResponse.json({ rows: data ?? [] }, { headers: { "cache-control": "private, no-store" } });
}
