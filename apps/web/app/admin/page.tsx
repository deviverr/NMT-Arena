import { notFound } from "next/navigation";
import { getAdminUserId } from "@/lib/auth/admin";
import { createServiceSupabase } from "@/lib/supabase/server";
import { ModerationActions } from "@/components/admin/ModerationActions";
import { ReleaseResetActions } from "@/components/admin/ReleaseResetActions";
import { PromoCodeManager } from "@/components/admin/PromoCodeManager";
import { SpotManager } from "@/components/admin/SpotManager";
import { SeasonManager } from "@/components/admin/SeasonManager";
import { ReviewButtons, UserAdminActions } from "@/components/admin/IntegrityActions";
import { kyivDayStart } from "@/lib/kyiv";

const REASON_UA: Record<string, string> = {
  ai_tab_used: "вкладка ШІ", ai_tab_open: "відкрита вкладка ШІ", ai_extension_present: "ШІ-розширення",
  long_time_away: "довго поза тестом", time_away: "поза тестом", many_switches: "багато перемикань",
  paste: "вставка", copy: "копіювання", too_fast: "занадто швидко", perfect_and_fast: "ідеально й швидко",
  no_answer_trace: "немає слідів відповідей", bot_like_timing: "таймінг як у бота",
  question_count_mismatch: "к-сть питань не збігається", statistical_outlier: "статистичний викид",
  legacy_client: "стара версія розширення", session_hash_mismatch: "хеш не збігається"
};

export const dynamic = "force-dynamic";

type FlaggedRow = {
  id: string;
  user_id: string;
  score: number;
  total_questions: number;
  score_percent: number;
  created_at: string;
  user: { username: string; is_banned: boolean } | null;
};

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ user?: string }> }) {
  const query = await searchParams;
  const adminId = await getAdminUserId();
  if (!adminId) notFound();

  const service = createServiceSupabase();
  const [{ data: flaggedRaw }, { data: paid }, { count: userCount }] = await Promise.all([
    service
      .from("test_sessions")
      .select("id, user_id, score, total_questions, score_percent, created_at, user:profiles(username, is_banned)")
      .eq("is_flagged", true)
      .order("created_at", { ascending: false })
      .limit(50),
    service.from("purchases").select("price_uah").eq("status", "paid"),
    service.from("profiles").select("id", { count: "exact", head: true })
  ]);

  const flagged = (flaggedRaw ?? []) as unknown as FlaggedRow[];

  // Integrity: review queue, stats, user lookup, audit log.
  const weekAgo = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
  const [{ data: pendingRaw }, pendingCount, sessionsToday, flagged7d, supporters, { data: donations }, { data: audit }] = await Promise.all([
    service
      .from("test_sessions")
      .select("id, user_id, test_key, source_url, score, total_questions, score_percent, time_spent_seconds, xp_earned, xp_multiplier, integrity_score, integrity, created_at, user:profiles(username, shadow_banned)")
      .eq("review_status", "pending")
      .order("created_at", { ascending: true })
      .limit(50),
    service.from("test_sessions").select("id", { count: "exact", head: true }).eq("review_status", "pending"),
    service.from("test_sessions").select("id", { count: "exact", head: true }).gte("created_at", kyivDayStart().toISOString()),
    service.from("test_sessions").select("id", { count: "exact", head: true }).gte("created_at", weekAgo).eq("is_flagged", true),
    service.from("profiles").select("id", { count: "exact", head: true }).gt("supporter_until", new Date().toISOString()),
    service.from("donations").select("amount, currency").limit(5000),
    service.from("admin_audit_logs").select("id, admin_id, action, metadata, created_at").order("created_at", { ascending: false }).limit(20)
  ]);
  type PendingRow = {
    id: string; user_id: string; test_key: string | null; source_url: string | null; score: number; total_questions: number;
    score_percent: number; time_spent_seconds: number; xp_earned: number; xp_multiplier: number; integrity_score: number | null;
    integrity: { status?: string; reasons?: string[]; legacy?: boolean } | null; created_at: string;
    user: { username: string; shadow_banned: boolean } | null;
  };
  const pending = (pendingRaw ?? []) as unknown as PendingRow[];
  const donationSums: Record<string, number> = {};
  for (const d of donations ?? []) donationSums[d.currency] = Math.round(((donationSums[d.currency] ?? 0) + Number(d.amount)) * 100) / 100;

  const lookup = query.user?.trim().replace(/^@/, "");
  const { data: target } = lookup
    ? await service.from("profiles").select("id, username, display_name, total_xp, coin_balance, is_banned, shadow_banned, supporter_until, streak_freezes").ilike("username", lookup.replace(/[%_\\]/g, (c) => `\\${c}`)).maybeSingle()
    : { data: null };
  const { data: targetSanctions } = target
    ? await service.from("user_sanctions").select("id, kind, reason, expires_at, revoked_at, xp_penalty, created_at").eq("user_id", target.id).is("revoked_at", null).order("created_at", { ascending: false }).limit(20)
    : { data: [] };
  const revenue = (paid ?? []).reduce((sum, p) => sum + Number(p.price_uah), 0);

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <h1 className="text-3xl font-black sm:text-4xl">Адмін-панель</h1>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="arena-card">
          <p className="text-sm text-subtle">Користувачів</p>
          <p className="text-3xl font-black">{userCount ?? 0}</p>
        </div>
        <div className="arena-card">
          <p className="text-sm text-subtle">Дохід (оплачено)</p>
          <p className="text-3xl font-black">{revenue.toLocaleString("uk-UA")} грн</p>
        </div>
        <div className="arena-card">
          <p className="text-sm text-subtle">Підозрілих сесій</p>
          <p className="text-3xl font-black">{flagged.length}</p>
        </div>
      </div>

      <section className="arena-card">
        <h2 className="text-2xl font-black">Підозрілі сесії</h2>
        {flagged.length === 0 ? (
          <p className="mt-3 text-muted">Чисто - підозрілих сесій немає.</p>
        ) : (
          <ul className="mt-4 space-y-2">
            {flagged.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-arena-50 px-4 py-3 dark:bg-arena-950">
                <div>
                  <p className="font-bold">
                    @{s.user?.username ?? "-"} · {s.score}/{s.total_questions} ({s.score_percent}%)
                    {s.user?.is_banned && <span className="ml-2 rounded bg-red-100 px-2 text-xs font-black text-red-700 dark:bg-red-950 dark:text-red-200">заблоковано</span>}
                  </p>
                  <p className="text-sm text-subtle">{new Date(s.created_at).toLocaleString("uk-UA")}</p>
                </div>
                <ModerationActions sessionId={s.id} userId={s.user_id} banned={s.user?.is_banned ?? false} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid gap-4 sm:grid-cols-4">
        {[
          ["Сесій сьогодні", sessionsToday.count ?? 0],
          ["На перевірці", pendingCount.count ?? 0],
          ["Підозрілих за 7 днів", flagged7d.count ?? 0],
          ["Підтримувачів 💚", supporters.count ?? 0]
        ].map(([label, value]) => (
          <div key={label as string} className="arena-card">
            <p className="text-sm text-subtle">{label}</p>
            <p className="text-3xl font-black">{value}</p>
          </div>
        ))}
      </div>
      {Object.keys(donationSums).length > 0 && (
        <p className="text-sm text-subtle">Донати (Ko-fi та ін.): {Object.entries(donationSums).map(([c, v]) => `${v} ${c}`).join(", ")}</p>
      )}

      <section className="arena-card">
        <h2 className="text-2xl font-black">Черга перевірки чесної гри</h2>
        <p className="mt-1 text-sm text-subtle">«Чисто» доплачує недоотриманий XP і знімає санкцію сесії з поверненням штрафу. «Списування» забирає XP сесії й дає позначку 🤖 на 7 днів.</p>
        {pending.length === 0 ? (
          <p className="mt-3 text-muted">Черга порожня.</p>
        ) : (
          <ul className="mt-4 space-y-2">
            {pending.map((s) => (
              <li key={s.id} className="flex flex-wrap items-start justify-between gap-3 rounded-2xl bg-arena-50 px-4 py-3 dark:bg-arena-950">
                <div className="min-w-0">
                  <p className="font-bold">
                    <a className="hover:underline" href={`/admin?user=${encodeURIComponent(s.user?.username ?? "")}`}>@{s.user?.username ?? "-"}</a>
                    {" · "}{s.score}/{s.total_questions} ({Number(s.score_percent)}%) · {Math.round(s.time_spent_seconds / 60)} хв · {s.xp_earned} XP ×{Number(s.xp_multiplier)}
                    {s.user?.shadow_banned && <span className="ml-2 rounded bg-slate-200 px-2 text-xs dark:bg-slate-800">shadow</span>}
                  </p>
                  <p className="text-sm text-subtle">
                    {s.test_key ?? s.source_url ?? "—"} · чесність {s.integrity_score ?? "—"}/100 · {s.integrity?.status ?? "—"}{s.integrity?.legacy ? " · legacy" : ""} · {new Date(s.created_at).toLocaleString("uk-UA")}
                  </p>
                  <p className="text-xs text-subtle">{(s.integrity?.reasons ?? []).map((r) => REASON_UA[r] ?? r).join(", ") || "без причин"}</p>
                </div>
                <ReviewButtons sessionId={s.id} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="arena-card">
        <h2 className="text-2xl font-black">Користувач</h2>
        <form className="mt-3 flex gap-2" method="get">
          <input name="user" defaultValue={lookup ?? ""} placeholder="нікнейм" className="min-h-11 flex-1 rounded-2xl border border-line-strong bg-card px-4" />
          <button className="arena-button" type="submit">Знайти</button>
        </form>
        {lookup && !target && <p className="mt-3 text-subtle">Не знайдено.</p>}
        {target && (
          <div className="mt-4 space-y-3">
            <p className="font-bold">
              <a className="hover:underline" href={`/profile/${target.username}`}>@{target.username}</a> · {target.total_xp} XP · {Number(target.coin_balance)} ₴ · заморозок: {target.streak_freezes}
              {target.is_banned && " · заблоковано"}{target.shadow_banned && " · тіньовий бан"}
              {target.supporter_until && Date.parse(target.supporter_until) > Date.now() ? ` · 💚 до ${new Date(target.supporter_until).toLocaleDateString("uk-UA")}` : ""}
            </p>
            <UserAdminActions
              userId={target.id}
              shadowBanned={target.shadow_banned}
              sanctions={(targetSanctions ?? []).map((x) => ({
                id: x.id,
                label: `${x.kind}${x.expires_at ? ` до ${new Date(x.expires_at).toLocaleString("uk-UA")}` : ""}${x.xp_penalty ? ` (−${x.xp_penalty} XP)` : ""}`
              }))}
            />
          </div>
        )}
      </section>

      <PromoCodeManager />
      <SpotManager />
      <SeasonManager />
      <ReleaseResetActions />

      <section className="arena-card">
        <h2 className="text-2xl font-black">Журнал дій адмінів</h2>
        <ul className="mt-3 space-y-1 text-sm">
          {(audit ?? []).map((a) => (
            <li key={a.id} className="break-all font-mono text-xs">
              {new Date(a.created_at).toLocaleString("uk-UA")} · {a.action} · {JSON.stringify(a.metadata).slice(0, 160)}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
