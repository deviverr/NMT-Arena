import { ImageResponse } from "next/og";
import { getSiteOrigin } from "@/lib/env";
import { createServiceSupabase } from "@/lib/supabase/server";

export const runtime = "edge";

export async function GET(_request: Request, { params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const supabase = createServiceSupabase();
  const { data: profile } = await supabase.from("profiles").select("display_name, total_xp, current_rank, shadow_banned").eq("username", username).maybeSingle();
  const visible = profile && !profile.shadow_banned ? profile : null;
  const name = visible?.display_name ?? username;
  const xp = visible?.total_xp ?? 0;
  const iconUrl = `${getSiteOrigin()}/favicon-96x96.png`;
  return new ImageResponse(
    (
      <div style={{ width: "1200px", height: "630px", display: "flex", flexDirection: "column", justifyContent: "center", padding: "70px", background: "linear-gradient(135deg,#D4EDDA,#1B8A4C)", color: "#062E18", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 36, fontWeight: 900 }}>
          <img alt="" src={iconUrl} width="56" height="56" style={{ objectFit: "contain" }} />
          НМТ Арена
        </div>
        <div style={{ marginTop: 60, fontSize: 78, fontWeight: 900 }}>{name}</div>
        <div style={{ marginTop: 20, fontSize: 42, fontWeight: 800 }}>{`${xp.toLocaleString("uk-UA")} XP · ${visible?.current_rank ?? "🎒 Школяр"}`}</div>
        <div style={{ marginTop: 70, fontSize: 30 }}>Змагайся з усією Україною на nmt-arena.fun</div>
      </div>
    ),
    { width: 1200, height: 630 }
  );
}
