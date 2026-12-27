import { NextResponse } from "next/server";
import { googleUnit, isSpotPlace, pickSpot, type SpotAnswer } from "@/lib/spots";
import { createServiceSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** What to show in a place: our banner first, else the Google unit, else nothing. */
export async function GET(request: Request) {
  const place = new URL(request.url).searchParams.get("place");
  if (!isSpotPlace(place)) return NextResponse.json({ error: "Невідоме місце" }, { status: 400 });

  const spot = await pickSpot(createServiceSupabase(), place).catch((err) => {
    console.error("[spots]", err);
    return null;
  });
  const answer: SpotAnswer = { spot, google: spot ? null : googleUnit(place) };
  return NextResponse.json(answer, { headers: { "Cache-Control": "public, max-age=60" } });
}
