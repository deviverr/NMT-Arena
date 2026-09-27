import { NextResponse } from "next/server";
import { createAnonSupabase } from "@/lib/supabase/server";
import { serverError } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { data, error } = await createAnonSupabase()
      .from("donations")
      .select("id, donor_name, amount, currency, created_at")
      .eq("is_public", true)
      .order("created_at", { ascending: false })
      .limit(20);
    if (error) throw error;
    const items = (data ?? []).map((d) => ({
      id: d.id,
      donor_name: d.donor_name?.trim() || "Анонім",
      amount: Number(d.amount),
      currency: d.currency,
      date: d.created_at
    }));
    return NextResponse.json({ items }, { headers: { "Cache-Control": "public, max-age=60, s-maxage=60" } });
  } catch (error) {
    return serverError("donations/recent", error);
  }
}
