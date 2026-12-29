import { ImageResponse } from "next/og";
import { getSiteOrigin } from "@/lib/env";

export const runtime = "edge";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const text = (name: string, fallback: string) => (url.searchParams.get(name) || fallback).slice(0, 40);
  const score = text("score", "0");
  const total = text("total", "0");
  const subject = text("subject", "НМТ");
  const username = text("username", "гравець");
  const isStory = url.searchParams.get("format") === "story";
  const iconUrl = `${getSiteOrigin()}/favicon-96x96.png`;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 70, background: "linear-gradient(160deg,#F6FAF7,#A8D5B5,#F59E0B)", color: "#062E18", fontFamily: "sans-serif", textAlign: "center" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18, fontSize: isStory ? 54 : 42, fontWeight: 900 }}>
          <img alt="" src={iconUrl} width={isStory ? "72" : "56"} height={isStory ? "72" : "56"} style={{ objectFit: "contain" }} />
          НМТ Арена
        </div>
        <div style={{ marginTop: 60, fontSize: isStory ? 96 : 78, fontWeight: 900 }}>{`${score}/${total}`}</div>
        <div style={{ marginTop: 24, fontSize: isStory ? 46 : 36, fontWeight: 800 }}>{`@${username} · ${subject}`}</div>
        <div style={{ marginTop: 60, fontSize: isStory ? 34 : 28 }}>Готуйся до НМТ з кайфом</div>
      </div>
    ),
    { width: isStory ? 1080 : 1200, height: isStory ? 1920 : 630 }
  );
}
