import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";

export async function GET() {
  const supabase = createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Потрібна авторизація" }, { status: 401 });

  const [events, cosmetics, loadout, badges, purchases] = await Promise.all([
    supabase.from("inventory_events").select("*, cosmetics(name_ua, type, rarity), badge_definitions(name_ua, emoji)").eq("user_id", auth.user.id).order("created_at", { ascending: false }).limit(100),
    supabase.from("user_cosmetics").select("*, cosmetics(*)").eq("user_id", auth.user.id).order("acquired_at", { ascending: false }),
    supabase.from("profile_loadout").select("*").eq("user_id", auth.user.id).maybeSingle(),
    supabase.from("user_badges").select("*, badge_definitions(*)").eq("user_id", auth.user.id).order("earned_at", { ascending: false }),
    supabase.from("purchases").select("*").eq("user_id", auth.user.id).order("created_at", { ascending: false }).limit(50)
  ]);

  return NextResponse.json({
    events: events.data ?? [],
    cosmetics: cosmetics.data ?? [],
    loadout: loadout.data ?? null,
    badges: badges.data ?? [],
    purchases: purchases.data ?? []
  });
}
