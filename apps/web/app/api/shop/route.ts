import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";

// Catalog + (when signed in) the user's owned cosmetics, equipped loadout, and coin balance.
export async function GET() {
  const supabase = createServerSupabase();

  const { data: cosmetics } = await supabase
    .from("cosmetics")
    .select("*")
    .eq("is_active", true)
    .order("type")
    .order("coin_price", { nullsFirst: false });

  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) {
    return NextResponse.json({ cosmetics: cosmetics ?? [], owned: [], loadout: null, coin_balance: 0, authed: false });
  }

  const [{ data: owned }, { data: loadout }, { data: profile }] = await Promise.all([
    supabase.from("user_cosmetics").select("cosmetic_id").eq("user_id", auth.user.id),
    supabase.from("profile_loadout").select("*").eq("user_id", auth.user.id).maybeSingle(),
    supabase.rpc("get_my_profile").maybeSingle()
  ]);

  return NextResponse.json({
    cosmetics: cosmetics ?? [],
    owned: (owned ?? []).map((row) => row.cosmetic_id),
    loadout: loadout ?? null,
    coin_balance: profile?.coin_balance ?? 0,
    authed: true
  });
}
