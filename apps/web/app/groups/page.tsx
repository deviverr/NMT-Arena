import type { Metadata } from "next";
import Link from "next/link";
import { createServerSupabase } from "@/lib/supabase/server";
import { CreateGroupForm, GroupActionButton, JoinGroupForm } from "@/components/groups/GroupForms";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Групи", robots: { index: false, follow: true } };

const groupTypeLabels: Record<string, string> = {
  general: "Команда друзів",
  school_class: "Шкільний клас",
  study_group: "Навчальна група"
};

export default async function GroupsPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const params = await searchParams;
  const supabase = createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();

  let myGroups: { id: string; name: string; group_type: string | null; member_count: number | null }[] = [];
  const { data: publicGroups } = await supabase
    .from("groups")
    .select("id, name, group_type, member_count, privacy")
    .eq("privacy", "public")
    .order("member_count", { ascending: false })
    .limit(12);

  let myRequests: { id: string; groups: { name: string } | null }[] = [];
  if (auth.user) {
    // The name of a private group stays hidden until the owner accepts.
    const { data: requests } = await supabase
      .from("group_join_requests")
      .select("id, groups(name)")
      .eq("user_id", auth.user.id)
      .eq("status", "pending");
    myRequests = (requests ?? []) as unknown as typeof myRequests;
    const { data: memberships } = await supabase
      .from("group_members")
      .select("group_id, groups(id, name, group_type, member_count)")
      .eq("user_id", auth.user.id);
    myGroups = (memberships ?? [])
      .map((m) => (m as unknown as { groups: typeof myGroups[number] | null }).groups)
      .filter((g): g is typeof myGroups[number] => Boolean(g));
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <div className="arena-card bg-gradient-to-br from-card via-arena-50 to-sky-50 dark:via-[#13251b] dark:to-[#101a24]">
        <h1 className="text-3xl font-black sm:text-4xl">Групи</h1>
        <p className="mt-2 max-w-2xl text-muted">Класи, школи та навчальні команди можуть мати власні рейтинги, приватні запрошення та вступ через підтвердження.</p>
      </div>

      {!auth.user ? (
        <div className="arena-card">
          <p className="text-muted">Увійди, щоб створювати групи та приєднуватися до них.</p>
          <Link className="arena-button mt-4" href={`/login?next=${encodeURIComponent(params.code ? `/groups?code=${encodeURIComponent(params.code)}` : "/groups")}`}>Увійти</Link>
        </div>
      ) : (
        <>
          {myGroups.length > 0 && (
            <section className="grid gap-4 md:grid-cols-3">
              {myGroups.map((group) => (
                <Link key={group.id} href={`/groups/${group.id}`} className="arena-card transition hover:scale-[1.01]">
                  <div className="text-sm font-extrabold uppercase tracking-wide text-accent">{groupTypeLabels[group.group_type ?? "general"]}</div>
                  <h2 className="mt-1 text-2xl font-black">{group.name}</h2>
                  <p className="mt-2 text-muted">{group.member_count ?? 1} учасник(ів)</p>
                </Link>
              ))}
            </section>
          )}
          {myRequests.length > 0 && (
            <section className="arena-card">
              <h2 className="text-2xl font-black">Мої заявки</h2>
              <ul className="mt-4 space-y-2">
                {myRequests.map((request) => (
                  <li key={request.id} className="flex items-center justify-between gap-3 rounded-2xl bg-arena-50 px-4 py-3 dark:bg-arena-950">
                    <span className="font-bold">{request.groups?.name ?? "Приватна група"} <span className="text-sm text-muted">чекає на підтвердження</span></span>
                    <GroupActionButton url="/api/groups/requests" method="DELETE" body={{ request_id: request.id }} label="Скасувати" question="Скасувати заявку на вступ?" />
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section className="grid gap-4 md:grid-cols-2">
            {params.code ? <JoinGroupForm initialCode={params.code} /> : null}
            <CreateGroupForm />
            {params.code ? null : <JoinGroupForm initialCode="" />}
          </section>
        </>
      )}

      {(publicGroups ?? []).length > 0 && (
        <section className="arena-card">
          <h2 className="text-2xl font-black">Публічні групи</h2>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            {(publicGroups ?? []).map((group) => (
              <Link key={group.id} href={`/groups/${group.id}`} className="rounded-2xl bg-arena-50 p-4 transition hover:-translate-y-1 hover:shadow-soft dark:bg-arena-950">
                <p className="text-xs font-black uppercase text-accent">{groupTypeLabels[group.group_type ?? "general"]}</p>
                <h3 className="mt-1 text-xl font-black">{group.name}</h3>
                <p className="mt-2 text-sm text-subtle">{group.member_count ?? 1} учасник(ів)</p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
