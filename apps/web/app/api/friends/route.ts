import { NextResponse } from "next/server";
import { friendRequestSchema, usernameLike } from "@nmt-arena/shared";
import { createServerSupabase } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { notify } from "@/lib/notify";
import { requestFriendMessage, type RequestFriendResult } from "@/lib/friends/relation";

// Send a friend request by username. Goes through public.request_friend(), which keeps one
// row per pair and turns a request towards someone who already asked us into an acceptance.
export async function POST(request: Request) {
  const supabase = createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Потрібна авторизація" }, { status: 401 });

  if (!rateLimit(`friends:request:${auth.user.id}`, 20, 60).ok) {
    return NextResponse.json({ error: "Забагато запитів" }, { status: 429 });
  }

  const body = friendRequestSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Некоректний нікнейм" }, { status: 400 });

  const { data: target } = await supabase.from("profiles").select("id").ilike("username", usernameLike(body.data.username)).maybeSingle();
  if (!target) return NextResponse.json({ error: "Користувача не знайдено" }, { status: 404 });
  if (target.id === auth.user.id) return NextResponse.json({ error: "Не можна додати себе" }, { status: 400 });

  const { data, error } = await supabase.rpc("request_friend", { p_addressee: target.id });
  if (error || !data) return NextResponse.json({ error: "Не вдалося надіслати запит" }, { status: 400 });
  const result = data as unknown as RequestFriendResult;

  if (!result.already) {
    const { data: me } = await supabase.from("profiles").select("username").eq("id", auth.user.id).single();
    const handle = `@${me?.username ?? "хтось"}`;
    if (result.auto_accepted) {
      await notify({ userId: target.id, type: "friend_accepted", title: "Новий друг", body: `${handle} прийняв ваш запит у друзі`, link: `/profile/${me?.username ?? ""}` });
    } else {
      await notify({ userId: target.id, type: "friend_request", title: "Новий запит у друзі", body: `${handle} хоче додати вас у друзі`, link: "/friends" });
    }
  }

  return NextResponse.json({ ok: true, status: result.status, id: result.id, autoAccepted: result.auto_accepted, message: requestFriendMessage(result) });
}
