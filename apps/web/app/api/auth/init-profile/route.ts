import { NextResponse } from "next/server";
import { createServerSupabase, createServiceSupabase } from "@/lib/supabase/server";
import { ensureProfile } from "@/lib/auth/ensure-profile";
import { rateLimit } from "@/lib/rate-limit";

// Cookie-based variant of /api/auth/ensure-profile used by the Navbar client when
// the profiles row is missing (e.g. email/password sign-ups that bypassed /callback).
export async function POST() {
  const supabase = createServerSupabase();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) return NextResponse.json({ error: "Потрібна авторизація" }, { status: 401 });

  if (!rateLimit(`init-profile:${auth.user.id}`, 5, 60).ok) {
    return NextResponse.json({ error: "Забагато запитів" }, { status: 429 });
  }

  const service = createServiceSupabase();
  await ensureProfile(service, auth.user);

  const { data: profile } = await service
    .from("profiles")
    .select("username, display_name, avatar_url, total_xp, current_rank, current_streak, coin_balance")
    .eq("id", auth.user.id)
    .single();

  return NextResponse.json({ ok: true, profile });
}
