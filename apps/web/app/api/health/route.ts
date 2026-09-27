import { NextResponse } from "next/server";
import { createServiceSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    const service = createServiceSupabase();
    const { error } = await service.from("subjects").select("id").limit(1);
    if (error) throw error;
    return NextResponse.json({ status: "ok", db: "ok" }, { headers });
  } catch (error) {
    console.error("[health]", error instanceof Error ? error.message : error);
    return NextResponse.json({ status: "error", db: "unreachable" }, { status: 503, headers });
  }
}
