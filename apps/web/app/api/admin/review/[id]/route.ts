import { NextResponse } from "next/server";
import { z } from "zod";
import { calculateCoinBonus } from "@nmt-arena/shared";
import { logAdminAction, requireAdmin } from "@/lib/auth/request";
import { getSiteOrigin } from "@/lib/env";
import { isSameOriginRequest, jsonError, readJson, serverError } from "@/lib/http";

export const dynamic = "force-dynamic";

const bodySchema = z.object({ decision: z.enum(["cleared", "cheating"]) });
const CHEATING_SANCTION_MS = 7 * 24 * 3600 * 1000;

export async function POST(request: Request, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  try {
    const params = await paramsPromise;
    if (!isSameOriginRequest(request, [getSiteOrigin(), new URL(request.url).origin])) {
      return jsonError("Джерело запиту не дозволене", 403);
    }
    const ctx = await requireAdmin(request);
    if (ctx instanceof NextResponse) return ctx;
    const { service } = ctx;
    if (!z.string().uuid().safeParse(params.id).success) return jsonError("Некоректний ідентифікатор", 400);
    const body = bodySchema.safeParse(await readJson(request));
    if (!body.success) return jsonError("Некоректне рішення", 400);

    const { data: session, error } = await service
      .from("test_sessions")
      .select("id, user_id, xp_earned, review_status, integrity")
      .eq("id", params.id)
      .maybeSingle();
    if (error) throw error;
    if (!session) return jsonError("Сесію не знайдено", 404);
    if (session.review_status === "cleared" || session.review_status === "cheating") {
      return jsonError("Рішення по цій сесії вже прийнято", 409);
    }

    // Claim the review atomically so two admins cannot double-apply.
    const { data: claimed, error: claimError } = await service
      .from("test_sessions")
      .update({ review_status: body.data.decision, is_flagged: body.data.decision === "cheating" })
      .eq("id", session.id)
      .eq("review_status", session.review_status)
      .select("id")
      .maybeSingle();
    if (claimError) throw claimError;
    if (!claimed) return jsonError("Рішення по цій сесії вже прийнято", 409);

    const details: Record<string, unknown> = { decision: body.data.decision };

    if (body.data.decision === "cleared") {
      const baseXp = Number((session.integrity as { base_xp?: number } | null)?.base_xp ?? 0);
      const missing = Math.max(0, Math.floor(baseXp) - session.xp_earned);
      let awarded = 0;
      if (missing > 0) {
        const { data, error: xpError } = await service.rpc("award_xp", {
          p_user_id: session.user_id,
          p_amount: missing,
          p_reason: "admin_adjust",
          p_session_id: session.id
        });
        if (xpError) throw xpError;
        awarded = data ?? 0;
        const { error: updError } = await service
          .from("test_sessions")
          .update({ xp_earned: session.xp_earned + awarded })
          .eq("id", session.id);
        if (updError) throw updError;
      }
      const { data: sanctions, error: sError } = await service
        .from("user_sanctions")
        .update({ revoked_at: new Date().toISOString() })
        .eq("session_id", session.id)
        .is("revoked_at", null)
        .select("id, xp_penalty");
      if (sError) throw sError;
      let refunded = 0;
      for (const s of sanctions ?? []) {
        if (s.xp_penalty > 0) {
          const { data, error: refundError } = await service.rpc("award_xp", {
            p_user_id: session.user_id,
            p_amount: s.xp_penalty,
            p_reason: "penalty_reversal",
            p_session_id: session.id
          });
          if (refundError) throw refundError;
          refunded += data ?? 0;
        }
      }
      // Coins for a cleared v2 session (legacy clients never earn coins; active sanctions block them).
      let coinsAwarded = 0;
      const isLegacy = Boolean((session.integrity as { legacy?: boolean } | null)?.legacy);
      const { data: stillSanctioned } = await service.from("active_sanctions").select("id").eq("user_id", session.user_id).limit(1);
      if (!isLegacy && (stillSanctioned ?? []).length === 0) {
        const { data: paid } = await service.from("coin_events").select("amount").eq("session_id", session.id).eq("reason", "test_bonus");
        const already = (paid ?? []).reduce((sum, e) => sum + Number(e.amount), 0);
        const due = calculateCoinBonus(session.xp_earned + awarded).total - already;
        if (due > 0) {
          const { data: coins, error: coinError } = await service.rpc("award_coins", {
            p_user_id: session.user_id, p_amount: due, p_reason: "test_bonus", p_session_id: session.id
          });
          if (coinError) throw coinError;
          coinsAwarded = Number(coins ?? 0);
        }
      }
      Object.assign(details, { xp_awarded: awarded, coins_awarded: coinsAwarded, sanctions_revoked: (sanctions ?? []).map((s) => s.id), xp_refunded: refunded });
    } else {
      const { data: events, error: evError } = await service
        .from("xp_events")
        .select("amount, reason")
        .eq("session_id", session.id)
        .eq("user_id", session.user_id);
      if (evError) throw evError;
      const clawback = (events ?? [])
        .filter((e) => e.amount > 0 && e.reason !== "penalty_reversal")
        .reduce((sum, e) => sum + e.amount, 0);
      const { data: target, error: tError } = await service.from("profiles").select("total_xp").eq("id", session.user_id).single();
      if (tError) throw tError;
      const toDeduct = Math.min(clawback, target.total_xp);
      let applied = 0;
      if (toDeduct > 0) {
        const { data, error: penError } = await service.rpc("award_xp", {
          p_user_id: session.user_id,
          p_amount: -toDeduct,
          p_reason: "penalty",
          p_session_id: session.id
        });
        if (penError) throw penError;
        applied = Math.abs(data ?? 0);
      }
      const { error: zeroError } = await service.from("test_sessions").update({ xp_earned: 0 }).eq("id", session.id);
      if (zeroError) throw zeroError;
      const expires = new Date(Date.now() + CHEATING_SANCTION_MS).toISOString();
      const { data: sanction, error: sanctionError } = await service
        .from("user_sanctions")
        .insert({
          user_id: session.user_id,
          kind: "cheating",
          reason: "admin_review",
          session_id: session.id,
          xp_penalty: applied,
          expires_at: expires,
          created_by: ctx.adminId
        })
        .select("id")
        .single();
      if (sanctionError) throw sanctionError;
      Object.assign(details, { xp_clawed_back: applied, sanction_id: sanction.id, sanction_until: expires });
    }

    await logAdminAction(ctx, {
      action: `review_${body.data.decision}`,
      targetUserId: session.user_id,
      targetSessionId: session.id,
      details
    });
    return NextResponse.json({ ok: true, ...details });
  } catch (error) {
    return serverError("admin/review/decision", error);
  }
}
