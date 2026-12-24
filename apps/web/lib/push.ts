import type { ServiceClient } from "@/lib/supabase/server";

/**
 * Expo push notifications (iOS APNs + Android FCM through Expo's push service).
 * https://docs.expo.dev/push-notifications/sending-notifications/
 * Best-effort: failures are logged, never thrown into the caller's request path.
 */
const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const BATCH = 100;

export type PushMessage = { title: string; body?: string; link?: string | null };

type ExpoTicket = { status: "ok" | "error"; details?: { error?: string } };

export function buildPushPayloads(tokens: string[], message: PushMessage) {
  return tokens.map((to) => ({
    to,
    title: message.title.slice(0, 120),
    body: (message.body ?? "").slice(0, 400),
    sound: "default" as const,
    data: message.link ? { link: message.link } : {}
  }));
}

/** Tokens Expo reports as unregistered (app uninstalled / token rotated) — to be deleted. */
export function deadTokens(tokens: string[], tickets: ExpoTicket[]): string[] {
  return tickets.flatMap((ticket, i) => (ticket.status === "error" && ticket.details?.error === "DeviceNotRegistered" && tokens[i] ? [tokens[i]!] : []));
}

export async function sendPush(service: ServiceClient, userId: string, message: PushMessage) {
  try {
    const { data, error } = await service.from("push_tokens").select("token").eq("user_id", userId);
    if (error || !data?.length) return;
    const tokens = data.map((row) => row.token);
    const headers: Record<string, string> = { "content-type": "application/json", accept: "application/json" };
    if (process.env.EXPO_ACCESS_TOKEN) headers.authorization = `Bearer ${process.env.EXPO_ACCESS_TOKEN}`;
    for (let i = 0; i < tokens.length; i += BATCH) {
      const chunk = tokens.slice(i, i + BATCH);
      const res = await fetch(EXPO_PUSH_URL, { method: "POST", headers, body: JSON.stringify(buildPushPayloads(chunk, message)) });
      if (!res.ok) {
        console.error(`[push] expo responded ${res.status}`);
        continue;
      }
      const json = (await res.json().catch(() => null)) as { data?: ExpoTicket[] } | null;
      const dead = deadTokens(chunk, json?.data ?? []);
      if (dead.length) await service.from("push_tokens").delete().in("token", dead);
    }
  } catch (error) {
    console.error("[push] send failed", error);
  }
}
