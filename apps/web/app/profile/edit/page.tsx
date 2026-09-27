import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { ProfileEditForm } from "@/components/profile/ProfileEditForm";

export const dynamic = "force-dynamic";

export default async function ProfileEditPage() {
  const supabase = createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");
  const { data: profile } = await supabase.rpc("get_my_profile").maybeSingle();
  if (!profile) redirect("/login");

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <ProfileEditForm
        username={profile.username}
        initial={{
          display_name: profile.display_name,
          bio: profile.bio,
          school: profile.school,
          college: profile.college,
          city: profile.city,
          region: profile.region,
          discord_username: profile.discord_username,
          instagram_handle: profile.instagram_handle,
          telegram_handle: profile.telegram_handle,
          avatar_url: profile.avatar_url
        }}
      />
    </div>
  );
}
