import { createServiceSupabase } from "@/lib/supabase/server";
import { sendPush } from "@/lib/push";

// Inserts an in-app notification for a user and pushes it to their phones (mobile app).
// Best-effort: never throws into the caller's request path. Call from API routes after a
// friend request, duel, season event, etc.
export async function notify(params: { userId: string; type: string; title: string; body?: string; link?: string }) {
  try {
    const service = createServiceSupabase();
    await service.from("notifications").insert({
      user_id: params.userId,
      type: params.type,
      title: params.title,
      body: params.body ?? "",
      link: params.link ?? null
    });
    await sendPush(service, params.userId, { title: params.title, body: params.body, link: params.link });
  } catch {
    /* swallow - a missed notification must not fail the action */
  }
}
