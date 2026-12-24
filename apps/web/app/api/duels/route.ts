import { NextResponse } from "next/server";
import { createDuelSchema } from "@nmt-arena/shared";
import { createServerSupabase, createServiceSupabase } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { capture, AnalyticsEvent } from "@/lib/analytics";
import { notify } from "@/lib/notify";

// Create a duel challenge to another user on a subject. Starts as 'pending' until accepted.
export async function POST(request: Request) {
  const supabase = createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Потрібна авторизація" }, { status: 401 });

  if (!rateLimit(`duels:create:${auth.user.id}`, 15, 60).ok) {
    return NextResponse.json({ error: "Забагато запитів" }, { status: 429 });
  }

  const body = createDuelSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Некоректні дані" }, { status: 400 });

  const service = createServiceSupabase();
  const { data: opponent } = await service
    .from("profiles")
    .select("id, is_banned, shadow_banned")
    .eq("username", body.data.opponent_username)
    .maybeSingle();
  if (!opponent || opponent.is_banned || opponent.shadow_banned) return NextResponse.json({ error: "Гравця не знайдено" }, { status: 404 });
  if (opponent.id === auth.user.id) return NextResponse.json({ error: "Не можна викликати самого себе" }, { status: 400 });

  const { data: subject } = await service.from("subjects").select("id, name_ua").eq("slug", body.data.subject_slug).single();
  if (!subject) return NextResponse.json({ error: "Предмет не знайдено" }, { status: 400 });

  // One open duel per pair and subject; cap open outgoing challenges.
  const [{ count: samePair }, { count: openOutgoing }] = await Promise.all([
    service.from("duels").select("id", { count: "exact", head: true })
      .eq("subject_id", subject.id).in("status", ["pending", "active"])
      .or(`and(challenger_id.eq.${auth.user.id},opponent_id.eq.${opponent.id}),and(challenger_id.eq.${opponent.id},opponent_id.eq.${auth.user.id})`),
    service.from("duels").select("id", { count: "exact", head: true }).eq("challenger_id", auth.user.id).eq("status", "pending")
  ]);
  if ((samePair ?? 0) > 0) return NextResponse.json({ error: "Дуель з цим гравцем уже триває" }, { status: 409 });
  if ((openOutgoing ?? 0) >= 10) return NextResponse.json({ error: "Забагато відкритих викликів" }, { status: 429 });

  const { error } = await service.from("duels").insert({
    challenger_id: auth.user.id,
    opponent_id: opponent.id,
    subject_id: subject.id
  });
  if (error) return NextResponse.json({ error: "Не вдалося створити дуель" }, { status: 400 });

  const { data: me } = await service.from("profiles").select("username").eq("id", auth.user.id).single();
  await notify({ userId: opponent.id, type: "duel", title: "Виклик на дуель", body: `@${me?.username ?? "хтось"} викликає вас на дуель (${subject.name_ua})`, link: "/duels" });

  void capture(AnalyticsEvent.duelCreated, { distinctId: auth.user.id, properties: { subject: body.data.subject_slug } });
  return NextResponse.json({ ok: true });
}
