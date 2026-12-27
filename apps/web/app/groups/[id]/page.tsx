import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { GroupActionButton, LeaveGroupButton, RespondGroupRequestButton } from "@/components/groups/GroupForms";
import { RankBadge } from "@/components/shared/RankBadge";
import { SharePanel } from "@/components/invites/SharePanel";
import { SanctionMark } from "@/components/ui/UserMarks";
import { getSiteOrigin } from "@/lib/env";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Група", robots: { index: false, follow: true } };

type MemberRow = {
  role: string | null;
  profiles: {
    id: string;
    username: string;
    display_name: string | null;
    total_xp: number;
    current_rank: string;
  } | null;
};

export default async function GroupPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();

  const { data: group } = await supabase
    .from("groups")
    .select("id, name, description, group_type, member_count, owner_id, privacy, join_mode")
    .eq("id", id)
    .maybeSingle();
  if (!group) notFound();

  const { data: rawMembers } = await supabase
    .from("group_members")
    .select("role, profiles(id, username, display_name, total_xp, current_rank)")
    .eq("group_id", id);

  const members = ((rawMembers ?? []) as unknown as MemberRow[])
    .filter((m) => m.profiles)
    .sort((a, b) => (b.profiles!.total_xp ?? 0) - (a.profiles!.total_xp ?? 0));

  const isMember = Boolean(auth.user && members.some((m) => m.profiles!.id === auth.user!.id));
  const isOwner = auth.user?.id === group.owner_id;
  const isGroupAdmin = isOwner || Boolean(auth.user && members.some((m) => m.profiles!.id === auth.user!.id && m.role === "admin"));
  // Invite code: members only (RPC returns null otherwise). Never derive links from Host headers.
  const { data: inviteCode } = isMember ? await supabase.rpc("group_invite_code", { p_group_id: group.id }) : { data: null };
  const inviteUrl = inviteCode ? `${getSiteOrigin()}/groups?code=${inviteCode}` : null;
  // Teacher integrity report (owner / group admins only; enforced by the RPC).
  const { data: report } = isGroupAdmin ? await supabase.rpc("group_integrity_report", { p_group_id: group.id }) : { data: null };
  const { data: sanctionRows } = members.length
    ? await supabase.from("active_sanctions").select("user_id").in("user_id", members.map((m) => m.profiles!.id))
    : { data: [] };
  const sanctioned = new Set((sanctionRows ?? []).map((row) => row.user_id));
  const { data: requests } = isOwner
    ? await supabase
      .from("group_join_requests")
      .select("id, status, profiles(username, display_name)")
      .eq("group_id", group.id)
      .eq("status", "pending")
    : { data: [] };

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <div className="arena-card">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-bold text-accent">Група</p>
            <h1 className="mt-1 text-4xl font-black">{group.name}</h1>
            {group.description && <p className="mt-2 text-muted">{group.description}</p>}
            <p className="mt-2 text-muted">{group.member_count ?? members.length} учасник(ів)</p>
            <p className="mt-2 text-sm font-bold text-subtle">{group.privacy === "private" ? "Приватна" : "Публічна"} - {group.join_mode === "approval" ? "вступ через підтвердження" : "вступ за кодом"}</p>
          </div>
          <div className="text-right">
            {inviteCode && (
              <div className="rounded-2xl bg-arena-50 px-4 py-3 dark:bg-arena-950">
                <div className="text-xs font-bold uppercase text-accent">Код запрошення</div>
                <div className="font-mono text-2xl font-black tracking-widest">{inviteCode}</div>
                {isOwner && (
                  <div className="mt-2">
                    <GroupActionButton url={`/api/groups/${group.id}/code`} label="Новий код" question="Створити новий код? Старий код і посилання перестануть працювати." />
                  </div>
                )}
              </div>
            )}
            {isMember && <div className="mt-3"><LeaveGroupButton groupId={group.id} /></div>}
          </div>
        </div>
      </div>

      {isMember && inviteUrl && inviteCode && <SharePanel title="Запрошення в групу" url={inviteUrl} code={inviteCode} />}

      {isOwner && (requests ?? []).length > 0 && (
        <div className="arena-card">
          <h2 className="text-2xl font-black">Запити на вступ</h2>
          <ul className="mt-4 space-y-2">
            {(requests ?? []).map((request) => {
              const profile = (request as unknown as { profiles?: { username: string; display_name: string | null } | null }).profiles;
              return (
                <li key={request.id} className="flex items-center justify-between gap-3 rounded-2xl bg-arena-50 px-4 py-3 dark:bg-arena-950">
                  <span className="font-bold">{profile?.display_name ?? profile?.username ?? "Користувач"}</span>
                  <RespondGroupRequestButton requestId={request.id} />
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="arena-card">
        <h2 className="text-2xl font-black">Рейтинг групи</h2>
        <ol className="mt-4 space-y-2">
          {members.map((m, index) => (
            <li key={m.profiles!.id} className="flex flex-wrap items-center gap-3 sm:flex-nowrap rounded-2xl bg-arena-50 px-4 py-3 dark:bg-arena-950">
              <span className="w-8 text-center text-lg font-black text-accent">{index + 1}</span>
              <Link href={`/profile/${m.profiles!.username}`} className="min-w-[70%] flex-1 break-words font-bold hover:underline sm:min-w-0">
                {m.profiles!.display_name ?? m.profiles!.username}
                {sanctioned.has(m.profiles!.id) && <SanctionMark className="ml-1" />}
                {m.role === "owner" && <span className="ml-2 text-xs font-bold text-amber-600 dark:text-amber-300">власник</span>}
              </Link>
              <RankBadge totalXp={m.profiles!.total_xp} />
              <span className="w-20 text-right font-black">{m.profiles!.total_xp} XP</span>
              {isOwner && m.profiles!.id !== group.owner_id && (
                <span className="ml-auto"><GroupActionButton
                  url={`/api/groups/${group.id}/members`}
                  method="DELETE"
                  body={{ user_id: m.profiles!.id }}
                  label="Вилучити"
                  question={`Вилучити ${m.profiles!.display_name ?? m.profiles!.username} з групи? Код запрошення зміниться, а повернутися можна буде лише за твоєю згодою.`}
                /></span>
              )}
            </li>
          ))}
        </ol>
      </div>

      {isGroupAdmin && report && report.length > 0 && (
        <div className="arena-card">
          <h2 className="text-2xl font-black">Звіт чесної гри</h2>
          <p className="mt-1 text-sm text-muted">
            Останні 30 днів. Бачать лише власник і адміністратори групи. Позначки — автоматичні підказки, а не вирок: поговоріть з учнем.
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="text-subtle">
                  <th className="py-2">Учень</th><th>Тестів</th><th>Підозрілих</th><th>Сер. чесність</th><th>Обмеження</th>
                </tr>
              </thead>
              <tbody>
                {report.map((row) => (
                  <tr key={row.user_id} className="border-t border-line">
                    <td className="py-2 font-bold">
                      <Link href={`/profile/${row.username}`} className="hover:underline">{row.display_name ?? row.username}</Link>
                    </td>
                    <td>{Number(row.tests_last_30d)}</td>
                    <td className={Number(row.flagged_last_30d) > 0 ? "font-black text-amber-600 dark:text-amber-300" : ""}>{Number(row.flagged_last_30d)}</td>
                    <td>{row.avg_integrity === null ? "—" : `${Number(row.avg_integrity)}/100`}</td>
                    <td>
                      {row.active_sanction
                        ? `🤖 ${row.active_sanction === "cheating" ? "списування" : "підозра на ШІ"}${row.sanction_expires_at ? ` до ${new Date(row.sanction_expires_at).toLocaleDateString("uk-UA")}` : ""}`
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
