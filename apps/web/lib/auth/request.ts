import type { User } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { createServerSupabase, createServiceSupabase, type ServiceClient } from "@/lib/supabase/server";
import { verifyTelegramAdmin } from "@/lib/auth/telegram";
import { jsonError } from "@/lib/http";

export function getBearerToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (!header) return null;
  const match = header.match(/^Bearer\s+(\S+)$/i);
  return match?.[1] ?? null;
}

/** Validates a Supabase access token from `Authorization: Bearer …` with GoTrue. */
export async function getUserFromBearer(
  request: Request,
  service: ServiceClient = createServiceSupabase()
): Promise<User | null> {
  const token = getBearerToken(request);
  if (!token || token.length > 4096) return null;
  const { data, error } = await service.auth.getUser(token);
  if (error || !data.user) return null;
  return data.user;
}

/** Cookie session user (validated with GoTrue, not just decoded). */
export async function getCookieUser() {
  const supabase = createServerSupabase();
  const { data, error } = await supabase.auth.getUser();
  return { supabase, user: error ? null : data.user };
}

/** Bearer token first (extension), then the cookie session (site). */
export async function getRequestUser(request: Request, service: ServiceClient = createServiceSupabase()) {
  if (getBearerToken(request)) return getUserFromBearer(request, service);
  const { user } = await getCookieUser();
  return user;
}

export type AdminContext = {
  /** Site admin profile id; null when authenticated via the Telegram mini-app. */
  adminId: string | null;
  source: "site" | "telegram";
  telegramUserId?: string;
  service: ServiceClient;
};

/**
 * Requires a site admin (profiles.is_admin checked with the service client) or a verified
 * Telegram mini-app admin (x-telegram-init-data header).
 */
export async function requireAdmin(request?: Request): Promise<AdminContext | NextResponse> {
  const service = createServiceSupabase();
  const { user } = await getCookieUser();
  if (user) {
    const { data: profile, error } = await service.from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
    if (error) throw error;
    if (profile?.is_admin) return { adminId: user.id, source: "site", service };
  }
  const initData = request?.headers.get("x-telegram-init-data") ?? "";
  const telegram = initData ? verifyTelegramAdmin(initData) : null;
  if (telegram) return { adminId: null, source: "telegram", telegramUserId: telegram.id, service };
  return user ? jsonError("Доступ заборонено", 403) : jsonError("Потрібна авторизація", 401);
}

/** Writes to beta's admin_audit_logs (admin_id, action, metadata). */
export async function logAdminAction(
  ctx: Pick<AdminContext, "adminId" | "source" | "telegramUserId" | "service">,
  entry: { action: string; targetUserId?: string | null; targetSessionId?: string | null; details?: Record<string, unknown> }
) {
  const { error } = await ctx.service.from("admin_audit_logs").insert({
    admin_id: ctx.adminId,
    action: entry.action,
    metadata: {
      ...(entry.details ?? {}),
      target_user_id: entry.targetUserId ?? null,
      target_session_id: entry.targetSessionId ?? null,
      source: ctx.source,
      telegram_user_id: ctx.telegramUserId ?? null
    } as never
  });
  if (error) throw error;
}
