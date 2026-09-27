import { redirect } from "next/navigation";
import { createServerSupabase, createServiceSupabase } from "@/lib/supabase/server";
import { ensureProfile } from "@/lib/auth/ensure-profile";

export const dynamic = "force-dynamic";

export default async function MyProfileResolver({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const params = await searchParams;
  const supabase = createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login?error=auth");

  const service = createServiceSupabase();
  await ensureProfile(service, auth.user).catch(() => null);
  const { data: profile } = await service.from("profiles").select("username").eq("id", auth.user.id).maybeSingle();
  if (!profile?.username) redirect("/profile/edit");

  const suffix = params.welcome === "1" ? "?welcome=1" : "";
  redirect(`/profile/${encodeURIComponent(profile.username)}${suffix}`);
}
