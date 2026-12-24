import { View } from "react-native";
import { getLevel, levelProgress } from "@nmt-arena/shared";
import { Card, CardTitle, Loading, ProgressBar, Row, Screen, Stat, Text } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { fmt } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import { useLoad } from "@/lib/use-load";
import { subjects } from "@/lib/subjects";

async function load(userId: string | null) {
  const [summary, top] = await Promise.all([
    api<{ stats: { players: number; sessions: number; badgesGiven: number } }>("/api/live-summary", { auth: false }).catch(() => null),
    supabase.from("leaderboard_global").select("display_name, username, total_xp").order("total_xp", { ascending: false }).limit(5)
  ]);
  let mine: { total_xp: number; streak: number; longest: number; tests: number; badges: number; bySubject: { slug: string; count: number; avg: number }[] } | null = null;
  if (userId) {
    const [profile, badges, rows] = await Promise.all([
      supabase.rpc("get_my_profile").maybeSingle(),
      supabase.from("user_badges").select("id", { count: "exact", head: true }).eq("user_id", userId),
      supabase.from("test_sessions").select("score, total_questions, subjects(slug)").eq("user_id", userId).limit(1000)
    ]);
    const agg = new Map<string, { count: number; sum: number }>();
    for (const r of (rows.data ?? []) as unknown as { score: number; total_questions: number; subjects: { slug: string } | null }[]) {
      const slug = r.subjects?.slug;
      if (!slug || !r.total_questions) continue;
      const a = agg.get(slug) ?? { count: 0, sum: 0 };
      a.count += 1;
      a.sum += (r.score / r.total_questions) * 100;
      agg.set(slug, a);
    }
    const p = profile.data;
    mine = p
      ? {
          total_xp: p.total_xp,
          streak: p.current_streak,
          longest: p.longest_streak,
          tests: p.tests_completed,
          badges: badges.count ?? 0,
          bySubject: [...agg].map(([slug, a]) => ({ slug, count: a.count, avg: Math.round(a.sum / a.count) }))
        }
      : null;
  }
  return { platform: summary?.stats ?? null, top: top.data ?? [], mine };
}

export default function StatsScreen() {
  const { session } = useAuth();
  const { data, loading, refreshing, refresh } = useLoad(() => load(session?.user.id ?? null), [session?.user.id]);
  if (loading && !data) return <Loading />;
  const m = data?.mine;
  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      {m ? (
        <>
          <Text variant="h2">Мій прогрес</Text>
          <Card>
            <Row style={{ justifyContent: "space-between" }}>
              <Text variant="h3">Рівень {getLevel(m.total_xp)}</Text>
              <Text variant="small">{fmt(m.total_xp)} XP</Text>
            </Row>
            <ProgressBar percent={levelProgress(m.total_xp).percent} />
          </Card>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            <Stat label="Тестів" value={fmt(m.tests)} />
            <Stat label="Бейджів" value={fmt(m.badges)} />
            <Stat label="Стрік" value={`🔥 ${m.streak}`} />
            <Stat label="Кращий стрік" value={fmt(m.longest)} />
          </View>
          <Card>
            <CardTitle icon="pie-chart">Предмети</CardTitle>
            {m.bySubject.length === 0 ? <Text variant="muted">Пройди перший тест, щоб побачити статистику за предметами.</Text> : null}
            {m.bySubject.map((s) => {
              const subject = subjects.find((x) => x.slug === s.slug);
              return (
                <View key={s.slug} style={{ gap: 4 }}>
                  <Row style={{ justifyContent: "space-between" }}>
                    <Text variant="h3">{subject?.icon} {subject?.nameUa ?? s.slug}</Text>
                    <Text variant="small">{s.count} тестів · {s.avg}%</Text>
                  </Row>
                  <ProgressBar percent={s.avg} color={subject?.color} height={6} />
                </View>
              );
            })}
          </Card>
        </>
      ) : null}
      <Text variant="h2">Платформа</Text>
      {data?.platform ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          <Stat label="Гравців" value={fmt(data.platform.players)} />
          <Stat label="Тестів" value={fmt(data.platform.sessions)} />
          <Stat label="Бейджів видано" value={fmt(data.platform.badgesGiven)} />
          <Stat label="Предметів" value={subjects.length} />
        </View>
      ) : null}
      <Card>
        <CardTitle icon="trophy">Топ-5</CardTitle>
        {(data?.top ?? []).map((r, i) => (
          <Row key={r.username ?? i} style={{ justifyContent: "space-between" }}>
            <Text>{i + 1}. {r.display_name ?? r.username}</Text>
            <Text style={{ fontWeight: "900" }}>{fmt(r.total_xp)} XP</Text>
          </Row>
        ))}
      </Card>
    </Screen>
  );
}
