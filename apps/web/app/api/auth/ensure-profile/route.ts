import { NextResponse } from "next/server";
import { extensionPreflight, withExtensionCors } from "@/lib/cors";
import { createServiceSupabase } from "@/lib/supabase/server";
import { ensureProfile } from "@/lib/auth/ensure-profile";
import { rateLimit } from "@/lib/rate-limit";

// Ensures a profile exists for the bearer-authenticated user (used by the extension
// popup after email/OAuth login, which doesn't pass through the web /callback).
// Returns the profile for the popup to display.
async function handler(request: Request) {
  const authHeader = request.headers.get("authorization");
  const token = authHeader?.startsWith("Bearer ") ? authHeader.slice("Bearer ".length) : null;
  if (!token) return NextResponse.json({ error: "Потрібна авторизація" }, { status: 401 });

  const supabase = createServiceSupabase();
  const { data: userResult, error: userError } = await supabase.auth.getUser(token);
  if (userError || !userResult.user) return NextResponse.json({ error: "Сесію не підтверджено" }, { status: 401 });

  if (!rateLimit(`ensure-profile:${userResult.user.id}`, 10, 60).ok) {
    return NextResponse.json({ error: "Забагато запитів" }, { status: 429 });
  }

  await ensureProfile(supabase, userResult.user);

  const { data: profile } = await supabase
    .from("profiles")
    .select("username, display_name, avatar_url, total_xp, current_rank, current_streak, coin_balance")
    .eq("id", userResult.user.id)
    .single();

  return NextResponse.json({ ok: true, profile });
}

export const OPTIONS = extensionPreflight("POST");
export const POST = withExtensionCors("POST", handler);
