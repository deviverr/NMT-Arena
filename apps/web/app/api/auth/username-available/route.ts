import { NextResponse } from "next/server";
import { usernameSchema } from "@nmt-arena/shared";
import { createServiceSupabase } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";

// Live username availability check for the signup form.
export async function GET(request: Request) {
  const u = new URL(request.url).searchParams.get("u") ?? "";
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "anon";
  if (!rateLimit(`username-check:${ip}`, 30, 60).ok) {
    return NextResponse.json({ error: "Забагато запитів" }, { status: 429 });
  }

  const parsed = usernameSchema.safeParse(u);
  if (!parsed.success) return NextResponse.json({ available: false, reason: "invalid" });

  const supabase = createServiceSupabase();
  const { count } = await supabase
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .ilike("username", parsed.data);

  return NextResponse.json({ available: (count ?? 0) === 0 });
}
