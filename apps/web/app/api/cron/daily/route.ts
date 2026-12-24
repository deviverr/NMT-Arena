import { NextResponse } from "next/server";
import { createServiceSupabase } from "@/lib/supabase/server";
import { requireEnv } from "@/lib/env";
import { jsonError, serverError } from "@/lib/http";
import { bearerMatches } from "@/lib/secure-compare";
import { addDays, kyivDateString } from "@/lib/kyiv";
import { challengeSubjectFor } from "@/lib/challenges";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    requireEnv("CRON_SECRET");
    if (!bearerMatches(request, process.env.CRON_SECRET)) return jsonError("Доступ заборонено", 401);

    const service = createServiceSupabase();
    const { data: subjectRows, error: sError } = await service.from("subjects").select("id, slug");
    if (sError) throw sError;
    const idBySlug = new Map((subjectRows ?? []).map((s) => [s.slug, s.id]));

    const today = kyivDateString();
    const dates = [today, addDays(today, 1)];
    const rows = dates.map((date) => {
      const subject = challengeSubjectFor(date);
      return {
        date,
        subject_id: idBySlug.get(subject.slug) ?? null,
        title_ua: `Щоденний виклик: ${subject.nameUa}`,
        description_ua: `Набери 70%+ у тесті з предмета «${subject.nameUa}» (від 10 завдань) та забери бонус XP. Перший переможець отримує ще +50 XP.`,
        min_score_percent: 70,
        xp_reward: 100,
        bonus_xp_for_first: 50
      };
    });
    const { data: created, error: cError } = await service
      .from("daily_challenges")
      .upsert(rows, { onConflict: "date", ignoreDuplicates: true })
      .select("date");
    if (cError) throw cError;

    const { data: freezes, error: fError } = await service.rpc("grant_supporter_freezes");
    if (fError) throw fError;

    const { data: brokenStreaks, error: bError } = await service.rpc("reset_broken_streaks");
    if (bError) throw bError;

    const { data: expiredDuels, error: dError } = await service.rpc("expire_duels");
    if (dError) throw dError;

    const { data: retention, error: rError } = await service.rpc("apply_retention");
    if (rError) throw rError;

    const { data: seasons, error: seasonError } = await service.rpc("roll_seasons");
    if (seasonError) throw seasonError;

    return NextResponse.json({
      ok: true,
      seasons,
      retention,
      streaks_reset: brokenStreaks ?? 0,
      duels_expired: expiredDuels ?? 0,
      challenges_created: (created ?? []).map((c) => c.date),
      supporter_freezes_granted: freezes ?? 0
    });
  } catch (error) {
    return serverError("cron/daily", error);
  }
}
