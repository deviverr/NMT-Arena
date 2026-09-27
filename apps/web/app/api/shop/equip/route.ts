import { NextResponse } from "next/server";
import { equipLoadoutSchema } from "@nmt-arena/shared";
import { createServerSupabase } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { capture, AnalyticsEvent } from "@/lib/analytics";

// Maps each loadout slot to the cosmetic type that may occupy it.
const SLOT_TYPE: Record<string, string> = {
  avatar_frame_id: "avatar_frame",
  hud_theme_id: "hud_theme",
  name_color_id: "name_color",
  flair_id: "flair"
};

// Equip / unequip cosmetics. Validates ownership and that each cosmetic's type
// matches the slot it's being placed in. RLS ensures users only touch their own loadout.
export async function POST(request: Request) {
  const supabase = createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Потрібна авторизація" }, { status: 401 });

  if (!rateLimit(`shop:equip:${auth.user.id}`, 30, 60).ok) {
    return NextResponse.json({ error: "Забагато запитів" }, { status: 429 });
  }

  const body = equipLoadoutSchema.safeParse(await request.json());
  if (!body.success) return NextResponse.json({ error: "Некоректні дані" }, { status: 400 });

  // Collect the non-null cosmetic ids the user wants to equip, then validate them in one query.
  const requested = Object.entries(body.data).filter(([, id]) => typeof id === "number") as [string, number][];
  if (requested.length > 0) {
    const ids = requested.map(([, id]) => id);
    const [{ data: owned }, { data: cosmetics }] = await Promise.all([
      supabase.from("user_cosmetics").select("cosmetic_id").eq("user_id", auth.user.id).in("cosmetic_id", ids),
      supabase.from("cosmetics").select("id, type").in("id", ids)
    ]);
    const ownedSet = new Set((owned ?? []).map((row) => row.cosmetic_id));
    const typeById = new Map((cosmetics ?? []).map((row) => [row.id, row.type]));

    for (const [slot, id] of requested) {
      if (!ownedSet.has(id)) return NextResponse.json({ error: "У вас немає цього предмета" }, { status: 400 });
      if (typeById.get(id) !== SLOT_TYPE[slot]) return NextResponse.json({ error: "Предмет не підходить для цього слота" }, { status: 400 });
    }
  }

  // Omitted slots keep their current value (the RPC replaces all four).
  const { data: current } = await supabase
    .from("profile_loadout")
    .select("avatar_frame_id, hud_theme_id, name_color_id, flair_id")
    .eq("user_id", auth.user.id)
    .maybeSingle();
  const pick = (key: keyof typeof body.data) =>
    (body.data[key] !== undefined ? body.data[key] : current?.[key]) ?? undefined;
  // equip_loadout (caller = auth.uid()); ownership/slot type are re-checked by profile_loadout_guard.
  const { error } = await supabase.rpc("equip_loadout", {
    p_avatar_frame_id: pick("avatar_frame_id"),
    p_hud_theme_id: pick("hud_theme_id"),
    p_name_color_id: pick("name_color_id"),
    p_flair_id: pick("flair_id")
  });
  if (error) return NextResponse.json({ error: "Не вдалося зберегти вигляд" }, { status: 400 });

  void capture(AnalyticsEvent.cosmeticEquipped, { distinctId: auth.user.id });

  return NextResponse.json({ ok: true });
}
