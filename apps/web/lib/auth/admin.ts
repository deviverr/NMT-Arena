import { createServerSupabase, createServiceSupabase } from "@/lib/supabase/server";
import { verifyTelegramAdmin } from "@/lib/auth/telegram";

export type AdminActor = {
  adminId: string | null;
  source: "site" | "telegram";
  telegramUserId?: string;
};

// Returns the authenticated user id only if they are an admin, else null.
// Used to gate /admin pages and admin API routes.
export async function getAdminUserId(): Promise<string | null> {
  const supabase = createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  // is_admin is not client-readable; check with the service client after GoTrue validated the user.
  const { data: profile } = await createServiceSupabase().from("profiles").select("is_admin").eq("id", auth.user.id).maybeSingle();
  return profile?.is_admin ? auth.user.id : null;
}

export async function getAdminActor(request?: Request): Promise<AdminActor | null> {
  const adminId = await getAdminUserId();
  if (adminId) return { adminId, source: "site" };

  const initData = request?.headers.get("x-telegram-init-data") ?? "";
  const telegramUser = initData ? verifyTelegramAdmin(initData) : null;
  if (!telegramUser) return null;

  return { adminId: null, source: "telegram", telegramUserId: telegramUser.id };
}
