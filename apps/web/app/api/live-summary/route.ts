import { NextResponse } from "next/server";
import { createServerSupabase, createServiceSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const noStoreHeaders = {
  "Cache-Control": "no-store, max-age=0"
};

export async function GET() {
  try {
    const supabase = createServerSupabase();
    const service = createServiceSupabase();
    const { data: auth } = await supabase.auth.getUser();

    const [players, sessions, badgesGiven, profile] = await Promise.all([
      service.from("profiles").select("id", { count: "exact", head: true }),
      service.from("test_sessions").select("id", { count: "exact", head: true }),
      service.from("user_badges").select("id", { count: "exact", head: true }),
      auth.user
        ? service
            .from("profiles")
            .select("username, display_name, avatar_url, total_xp, current_rank, coin_balance, current_streak, tests_completed")
            .eq("id", auth.user.id)
            .maybeSingle()
        : Promise.resolve({ data: null })
    ]);

    return NextResponse.json(
      {
        stats: {
          players: players.count ?? 0,
          sessions: sessions.count ?? 0,
          badgesGiven: badgesGiven.count ?? 0
        },
        profile: profile.data ?? null
      },
      { headers: noStoreHeaders }
    );
  } catch {
    return NextResponse.json(
      { stats: { players: 0, sessions: 0, badgesGiven: 0 }, profile: null },
      { headers: noStoreHeaders }
    );
  }
}
