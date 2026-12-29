import type { Metadata } from "next";
import Link from "next/link";
import { createServerSupabase } from "@/lib/supabase/server";
import { AddFriendForm, RemoveFriendButton, RespondButtons } from "@/components/friends/FriendActions";
import { groupFriendRows } from "@/lib/friends/relation";
import { SharePanel } from "@/components/invites/SharePanel";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Друзі", robots: { index: false, follow: true } };

type ProfileLite = { username: string; display_name: string | null; total_xp: number } | null;
type FriendRow = {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: string | null;
  requester: ProfileLite;
  addressee: ProfileLite;
};

function PersonRow({ profile, trailing }: { profile: ProfileLite; trailing?: React.ReactNode }) {
  if (!profile) return null;
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-2xl bg-arena-50 px-4 py-3 dark:bg-arena-950">
      <Link href={`/profile/${profile.username}`} className="min-w-0 flex-1 basis-40 break-words font-bold hover:underline">
        {profile.display_name ?? profile.username}
        <span className="ml-2 text-sm font-normal text-slate-500">@{profile.username}</span>
      </Link>
      <span className="font-black">{profile.total_xp} XP</span>
      {trailing}
    </li>
  );
}

export default async function FriendsPage({ searchParams }: { searchParams: Promise<{ invite?: string }> }) {
  const params = await searchParams;
  const supabase = createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();

  if (!auth.user) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <div className="arena-card">
          <h1 className="text-4xl font-black">Друзі</h1>
          <p className="mt-2 text-slate-600 dark:text-arena-100/80">Увійди, щоб додавати друзів і змагатися.</p>
          <Link className="arena-button mt-4" href={`/login?next=${encodeURIComponent(params.invite ? `/friends?invite=${encodeURIComponent(params.invite)}` : "/friends")}`}>Увійти</Link>
        </div>
      </div>
    );
  }

  const { data: rows } = await supabase
    .from("friends")
    .select("id, requester_id, addressee_id, status, requester:profiles!friends_requester_id_fkey(username, display_name, total_xp), addressee:profiles!friends_addressee_id_fkey(username, display_name, total_xp)");

  const friends = (rows ?? []) as unknown as FriendRow[];
  const me = auth.user.id;
  const { data: myProfile } = await supabase.from("profiles").select("username").eq("id", me).maybeSingle();
  const inviteUrl = myProfile?.username ? `/friends?invite=${myProfile.username}` : "/friends";
  const { incoming, outgoing, accepted } = groupFriendRows(friends, me);

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-4xl font-black">Друзі</h1>
        <p className="mt-2 text-slate-600 dark:text-arena-100/80">Додавай друзів за нікнеймом і слідкуй за їхнім прогресом.</p>
      </div>

      <AddFriendForm initialUsername={params.invite ?? ""} />
      {myProfile?.username && <SharePanel title="QR для запиту в друзі" url={`${process.env.NEXT_PUBLIC_SITE_URL || "https://nmt-arena.fun"}${inviteUrl}`} />}

      {incoming.length > 0 && (
        <section className="arena-card">
          <h2 className="text-2xl font-black">Вхідні запити</h2>
          <ul className="mt-4 space-y-2">
            {incoming.map((f) => (
              <PersonRow key={f.id} profile={f.requester} trailing={<RespondButtons requestId={f.id} />} />
            ))}
          </ul>
        </section>
      )}

      <section className="arena-card">
        <h2 className="text-2xl font-black">Друзі</h2>
        {accepted.length === 0 ? (
          <p className="mt-3 text-slate-600 dark:text-arena-100/80">Поки що немає друзів. Надішли перший запит.</p>
        ) : (
          <ul className="mt-4 space-y-2">
            {accepted.map((f) => {
              const other = f.requester_id === me ? f.addressee : f.requester;
              return (
                <PersonRow
                  key={f.id}
                  profile={other}
                  trailing={<RemoveFriendButton rowId={f.id} label="Видалити" confirmText={`Видалити @${other?.username ?? ""} з друзів?`} />}
                />
              );
            })}
          </ul>
        )}
      </section>

      {outgoing.length > 0 && (
        <section className="arena-card">
          <h2 className="text-2xl font-black">Надіслані запити</h2>
          <ul className="mt-4 space-y-2">
            {outgoing.map((f) => (
              <PersonRow key={f.id} profile={f.addressee} trailing={<><span className="text-sm font-bold text-slate-500">Запит надіслано</span><RemoveFriendButton rowId={f.id} label="Скасувати" /></>} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
