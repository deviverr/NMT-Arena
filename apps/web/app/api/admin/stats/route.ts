import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/request";
import { NO_STORE, serverError } from "@/lib/http";
import { kyivDayStart } from "@/lib/kyiv";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const ctx = await requireAdmin(request);
    if (ctx instanceof NextResponse) return ctx;
    const { service } = ctx;
    const todayStart = kyivDayStart().toISOString();
    const weekAgo = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();

    const [users, sessionsToday, sessionsWeek, flaggedWeek, pending, donations, supporters] = await Promise.all([
      service.from("profiles").select("id", { count: "exact", head: true }),
      service.from("test_sessions").select("id", { count: "exact", head: true }).gte("created_at", todayStart),
      service.from("test_sessions").select("id", { count: "exact", head: true }).gte("created_at", weekAgo),
      service.from("test_sessions").select("id", { count: "exact", head: true }).gte("created_at", weekAgo).eq("is_flagged", true),
      service.from("test_sessions").select("id", { count: "exact", head: true }).eq("review_status", "pending"),
      service.from("donations").select("amount, currency"),
      service.from("profiles").select("id", { count: "exact", head: true }).gt("supporter_until", new Date().toISOString())
    ]);
    for (const r of [users, sessionsToday, sessionsWeek, flaggedWeek, pending, donations, supporters]) {
      if (r.error) throw r.error;
    }

    const donationsByCurrency: Record<string, number> = {};
    for (const d of donations.data ?? []) {
      donationsByCurrency[d.currency] = Math.round(((donationsByCurrency[d.currency] ?? 0) + Number(d.amount)) * 100) / 100;
    }
    const week = sessionsWeek.count ?? 0;
    return NextResponse.json(
      {
        users: users.count ?? 0,
        sessions_today: sessionsToday.count ?? 0,
        sessions_7d: week,
        flagged_7d: flaggedWeek.count ?? 0,
        flagged_percent_7d: week ? Math.round(((flaggedWeek.count ?? 0) / week) * 1000) / 10 : 0,
        pending_reviews: pending.count ?? 0,
        active_supporters: supporters.count ?? 0,
        donations_sum: donationsByCurrency
      },
      { headers: NO_STORE }
    );
  } catch (error) {
    return serverError("admin/stats", error);
  }
}
