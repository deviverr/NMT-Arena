import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";

// Recent notifications + unread count for the signed-in user (navbar bell).
export async function GET() {
  const supabase = createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ items: [], unread: 0 });

  const [{ data: items }, { count }] = await Promise.all([
    supabase.from("notifications").select("id, type, title, body, link, is_read, created_at").order("created_at", { ascending: false }).limit(20),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("is_read", false)
  ]);

  return NextResponse.json({ items: items ?? [], unread: count ?? 0 });
}
