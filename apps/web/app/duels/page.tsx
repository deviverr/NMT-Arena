import type { Metadata } from "next";
import Link from "next/link";
import { createServerSupabase } from "@/lib/supabase/server";
import { CreateDuelForm, RespondDuelButtons } from "@/components/duels/DuelActions";
import { SharePanel } from "@/components/invites/SharePanel";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Дуелі", robots: { index: false, follow: true } };

type ProfileLite = { username: string; display_name: string | null } | null;
type DuelRow = {
  id: string;
  challenger_id: string;
  opponent_id: string;
  status: string;
  subject_id: number | null;
  challenger_score_percent: number | null;
  opponent_score_percent: number | null;
  winner_id: string | null;
  coin_reward: number;
  expires_at: string | null;
  challenger: ProfileLite;
  opponent: ProfileLite;
  subject: { name_ua: string } | null;
};

function name(p: ProfileLite) {
  return p ? p.display_name ?? p.username : "-";
}

export default async function DuelsPage({ searchParams }: { searchParams: Promise<{ opponent?: string }> }) {
  const params = await searchParams;
  const supabase = createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();

  if (!auth.user) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <div className="arena-card">
          <h1 className="text-3xl font-black sm:text-4xl">Дуелі</h1>
          <p className="mt-2 text-muted">Увійди, щоб викликати друзів на дуель.</p>
          <Link className="arena-button mt-4" href={`/login?next=${encodeURIComponent(params.opponent ? `/duels?opponent=${encodeURIComponent(params.opponent)}` : "/duels")}`}>Увійти</Link>
        </div>
      </div>
    );
  }

  const { data } = await supabase
    .from("duels")
    .select("id, challenger_id, opponent_id, status, subject_id, challenger_score_percent, opponent_score_percent, winner_id, coin_reward, expires_at, challenger:profiles!duels_challenger_id_fkey(username, display_name), opponent:profiles!duels_opponent_id_fkey(username, display_name), subject:subjects(name_ua)")
    .order("created_at", { ascending: false });

  const duels = (data ?? []) as unknown as DuelRow[];
  const me = auth.user.id;
  const { data: myProfile } = await supabase.from("profiles").select("username").eq("id", me).maybeSingle();
  const incoming = duels.filter((d) => d.status === "pending" && d.opponent_id === me);
  const outgoing = duels.filter((d) => d.status === "pending" && d.challenger_id === me);
  const active = duels.filter((d) => d.status === "active");
  const finished = duels.filter((d) => d.status === "completed");

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-3xl font-black sm:text-4xl">Дуелі</h1>
        <p className="mt-2 text-muted">
          Виклич друга на найкращий результат з предмета протягом 24 годин. Переможець отримує гривеньки.
        </p>
      </div>

      <CreateDuelForm initialOpponent={params.opponent ?? ""} />
      {myProfile?.username && <SharePanel title="QR для дуелі" url={`${process.env.NEXT_PUBLIC_SITE_URL || "https://nmt-arena.fun"}/duels?opponent=${myProfile.username}`} />}

      {incoming.length > 0 && (
        <section className="arena-card">
          <h2 className="text-2xl font-black">Виклики тобі</h2>
          <ul className="mt-4 space-y-2">
            {incoming.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-arena-50 px-4 py-3 dark:bg-arena-950">
                <span className="font-bold">{name(d.challenger)} · {d.subject?.name_ua ?? "будь-який предмет"}</span>
                <RespondDuelButtons duelId={d.id} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {outgoing.length > 0 && (
        <section className="arena-card">
          <h2 className="text-2xl font-black">Твої виклики</h2>
          <ul className="mt-4 space-y-2">
            {outgoing.map((d) => (
              <li key={d.id} className="rounded-2xl bg-arena-50 px-4 py-3 dark:bg-arena-950">
                <p className="font-bold">{name(d.opponent)} · {d.subject?.name_ua ?? "будь-який предмет"}</p>
                <p className="text-sm text-subtle">Чекаємо на відповідь</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="arena-card">
        <h2 className="text-2xl font-black">Активні</h2>
        {active.length === 0 ? (
          <p className="mt-3 text-muted">Немає активних дуелей. Проходь тест із потрібного предмета (від 10 завдань), щоб зарахувати результат.</p>
        ) : (
          <ul className="mt-4 space-y-2">
            {active.map((d) => (
              <li key={d.id} className="rounded-2xl bg-arena-50 px-4 py-3 dark:bg-arena-950">
                <p className="font-bold">{name(d.challenger)} vs {name(d.opponent)} · {d.subject?.name_ua ?? "-"}</p>
                <p className="text-sm text-subtle">
                  {d.challenger_score_percent ?? "-"}% vs {d.opponent_score_percent ?? "-"}% · нагорода ₴{d.coin_reward}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {finished.length > 0 && (
        <section className="arena-card">
          <h2 className="text-2xl font-black">Завершені</h2>
          <ul className="mt-4 space-y-2">
            {finished.map((d) => (
              <li key={d.id} className="rounded-2xl bg-arena-50 px-4 py-3 dark:bg-arena-950">
                <p className="font-bold">
                  {name(d.challenger)} {d.challenger_score_percent}% - {d.opponent_score_percent}% {name(d.opponent)}
                </p>
                <p className="text-sm font-black text-accent">
                  {d.winner_id ? `Переможець: ${d.winner_id === d.challenger_id ? name(d.challenger) : name(d.opponent)}` : "Нічия"}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
