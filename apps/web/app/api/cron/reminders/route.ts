import { NextResponse } from "next/server";
import { createServiceSupabase } from "@/lib/supabase/server";
import { sendEmail, emailTemplate, EMAIL_CONFIGURED } from "@/lib/email/resend";
import { getPublicEnv } from "@/lib/env";
import { bearerMatches } from "@/lib/secure-compare";
import { addDays, kyivDateString } from "@/lib/kyiv";


// Scheduled job (call from Supabase cron / external scheduler) that emails users whose
// streak is about to break: they tested yesterday but not today. Deduped via notifications_log.
// Protected by a bearer secret. Safe no-op if email isn't configured.
export async function POST(request: Request) {
  if (!bearerMatches(request, process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  if (!EMAIL_CONFIGURED) return NextResponse.json({ ok: true, sent: 0, note: "email not configured" });

  const service = createServiceSupabase();
  const yesterday = addDays(kyivDateString(), -1);

  // Streak at risk: last active yesterday with a live streak.
  const { data: atRisk } = await service
    .from("profiles")
    .select("id, username, current_streak")
    .eq("last_active_date", yesterday)
    .gt("current_streak", 0)
    .eq("email_notifications", true)
    .limit(500);

  const base = getPublicEnv().apiUrl;
  let sent = 0;

  for (const profile of atRisk ?? []) {
    // Dedupe: skip if already reminded today.
    const { error: logError } = await service
      .from("notifications_log")
      .insert({ user_id: profile.id, type: "streak_reminder" });
    if (logError) continue; // unique violation => already sent today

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

  return NextResponse.json({ ok: true, sent });
}
