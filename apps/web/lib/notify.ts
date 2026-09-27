import { createServiceSupabase } from "@/lib/supabase/server";

// Inserts an in-app notification for a user. Best-effort: never throws into the caller's
// request path. Call from API routes after a friend request, duel, season event, etc.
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
  } catch {
    /* swallow - a missed notification must not fail the action */
  }
}
