import { NextResponse } from "next/server";
import { createServiceSupabase } from "@/lib/supabase/server";
import { sendEmail, emailTemplate, EMAIL_CONFIGURED } from "@/lib/email/resend";
import { getPublicEnv } from "@/lib/env";
import { serverError } from "@/lib/http";
import { bearerMatches } from "@/lib/secure-compare";
import { addDays, kyivDateString } from "@/lib/kyiv";
import { sendPush } from "@/lib/push";

// Scheduled job (call from Supabase cron / external scheduler) that reminds users whose
// streak is about to break: they tested yesterday but not today. Push to the mobile app
// (devices that registered a token) and email (when configured and opted in).
// Deduped via notifications_log. Protected by a bearer secret.
export async function POST(request: Request) {
  if (!bearerMatches(request, process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const service = createServiceSupabase();
  const yesterday = addDays(kyivDateString(), -1);

  const base = getPublicEnv().apiUrl;
  let sent = 0;
  let pushed = 0;

  // Streak at risk: last active yesterday with a live streak. Pages by id, so nobody is skipped.
  const PAGE = 500;
  let after = "00000000-0000-0000-0000-000000000000";
  for (;;) {
    const { data: atRisk, error } = await service
      .from("profiles")
      .select("id, username, current_streak, email_notifications")
      .eq("last_active_date", yesterday)
      .gt("current_streak", 0)
      .gt("id", after)
      .order("id")
      .limit(PAGE);
    if (error) return serverError("cron/reminders", error);

    for (const profile of atRisk) {
      // Dedupe: skip if already reminded today.
      const { error: logError } = await service
        .from("notifications_log")
        .insert({ user_id: profile.id, type: "streak_reminder" });
      if (logError) continue; // unique violation => already sent today

      await sendPush(service, profile.id, {
        title: `🔥 Стрік ${profile.current_streak} дн. під загрозою`,
        body: "Пройди хоча б один тест сьогодні, щоб не обнулити стрік.",
        link: "/train"
      });
      pushed += 1;

      if (!EMAIL_CONFIGURED || !profile.email_notifications) continue;
      const { data: userRes } = await service.auth.admin.getUserById(profile.id);
      const email = userRes.user?.email;
      if (!email) continue;

      const ok = await sendEmail({
        to: email,
        subject: `🔥 Не загуби свій стрік (${profile.current_streak} дн.)`,
        html: emailTemplate(
          `Твій стрік - ${profile.current_streak} днів!`,
          "Пройди хоча б один тест сьогодні, щоб не обнулити стрік і не втратити множник XP.",
          "Продовжити стрік",
          `${base}/install`
        )
      });
      if (ok) sent += 1;
    }

    if (atRisk.length < PAGE) break;
    after = atRisk[atRisk.length - 1]!.id;
  }

  return NextResponse.json({ ok: true, sent, pushed });
}
