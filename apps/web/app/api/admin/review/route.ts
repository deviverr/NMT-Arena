import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/request";
import { NO_STORE, serverError } from "@/lib/http";

export const dynamic = "force-dynamic";

type IntegrityJson = { status?: string; reasons?: string[]; signals?: unknown; server_seconds?: number; base_xp?: number };

export async function GET(request: Request) {
  try {
    const ctx = await requireAdmin(request);
    if (ctx instanceof NextResponse) return ctx;
    const url = new URL(request.url);
    const limit = Math.min(200, Math.max(1, Number(url.searchParams.get("limit")) || 100));

    const { data: sessions, error } = await ctx.service
      .from("test_sessions")
      .select("id, user_id, test_key, score, total_questions, score_percent, time_spent_seconds, xp_earned, xp_multiplier, integrity_score, integrity, is_flagged, review_status, created_at")
      .eq("review_status", "pending")
      .order("created_at", { ascending: true })
      .limit(limit);
    if (error) throw error;

    const userIds = [...new Set((sessions ?? []).map((s) => s.user_id))];
    const { data: users, error: usersError } = userIds.length
      ? await ctx.service.from("profiles").select("id, username, display_name, total_xp, shadow_banned").in("id", userIds)
      : { data: [], error: null };
    if (usersError) throw usersError;
    const byId = new Map((users ?? []).map((u) => [u.id, u]));

    const items = (sessions ?? []).map((s) => {
      const integrity = (s.integrity ?? {}) as IntegrityJson;
      return {
        id: s.id,
        created_at: s.created_at,
        test_key: s.test_key,
        score: s.score,
        total_questions: s.total_questions,
        score_percent: Number(s.score_percent),
        time_spent_seconds: s.time_spent_seconds,
        xp_earned: s.xp_earned,
        xp_multiplier: Number(s.xp_multiplier),
        integrity_score: s.integrity_score,
        integrity_status: integrity.status ?? null,
        reasons: integrity.reasons ?? [],
        signals: integrity.signals ?? null,
        base_xp: integrity.base_xp ?? null,
        user: byId.get(s.user_id) ?? { id: s.user_id, username: null, display_name: null }
      };
    });
    return NextResponse.json({ items }, { headers: NO_STORE });
  } catch (error) {
    return serverError("admin/review", error);
  }
}
