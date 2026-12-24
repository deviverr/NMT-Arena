import { useState } from "react";
import { ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { TabHeader } from "@/components/tab-header";
import { Chip, Empty, ErrorBox, ListItem, Loading, Screen, Text } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { fmt } from "@/lib/format";
import { useLoad } from "@/lib/use-load";
import { supabase } from "@/lib/supabase";
import { useColors } from "@/lib/theme";
import { subjects } from "@/lib/subjects";

type Row = {
  id: string;
  username: string;
  display_name: string | null;
  xp: number;
  tests: number;
  streak: number | null;
  rank: number;
  supporter: boolean;
  sanction: boolean;
  nameColor: string | null;
};

async function withNameColors(rows: Row[]): Promise<Row[]> {
  if (!rows.length) return rows;
  const { data: loadouts } = await supabase.from("profile_loadout").select("user_id, name_color_id").in("user_id", rows.map((r) => r.id));
  const ids = [...new Set((loadouts ?? []).map((l) => l.name_color_id).filter((id): id is number => typeof id === "number"))];
  const { data: colors } = ids.length ? await supabase.from("cosmetics").select("id, css_value").in("id", ids).eq("type", "name_color") : { data: [] };
  const colorById = new Map((colors ?? []).map((c) => [c.id, c.css_value]));
  const byUser = new Map((loadouts ?? []).map((l) => [l.user_id, colorById.get(l.name_color_id ?? -1) ?? null]));
  // Only plain colours render natively; gradients fall back to the default text colour.
  return rows.map((r) => {
    const css = byUser.get(r.id) ?? null;
    return { ...r, nameColor: css && /^#[0-9a-f]{3,8}$/i.test(css) ? css : null };
  });
}

async function loadBoard(subject: string | null): Promise<Row[]> {
  if (!subject) {
    const { data, error } = await supabase.from("leaderboard_global").select("*").order("total_xp", { ascending: false }).limit(50);
    if (error) throw error;
    const rows = (data ?? [])
      .filter((r) => r.id && r.username)
      .map((r, i) => ({
        id: r.id!,
        username: r.username!,
        display_name: r.display_name,
        xp: Number(r.total_xp ?? 0),
        tests: Number(r.tests_completed ?? 0),
        streak: Number(r.current_streak ?? 0),
        rank: Number(r.global_rank ?? i + 1),
        supporter: Boolean((r as { is_supporter?: boolean | null }).is_supporter),
        sanction: Boolean((r as { has_sanction?: boolean | null }).has_sanction),
        nameColor: null
      }));
    return withNameColors(rows);
  }
  const { data, error } = await supabase
    .from("leaderboard_by_subject")
    .select("user_id, username, display_name, subject_xp, tests_in_subject, is_supporter, subject_rank")
    .eq("subject_slug", subject)
    .order("subject_xp", { ascending: false })
    .limit(50);
  if (error) throw error;
  const base = (data ?? [])
    .filter((r) => r.user_id && r.username)
    .map((r, i) => ({
      id: r.user_id!,
      username: r.username!,
      display_name: r.display_name,
      xp: Number(r.subject_xp ?? 0),
      tests: Number(r.tests_in_subject ?? 0),
      streak: null,
      rank: Number(r.subject_rank ?? i + 1),
      supporter: Boolean(r.is_supporter),
      sanction: false,
      nameColor: null
    }));
  const { data: sanctions } = base.length ? await supabase.from("active_sanctions").select("user_id").in("user_id", base.map((r) => r.id)) : { data: [] };
  const sanctioned = new Set((sanctions ?? []).map((s) => s.user_id));
  return withNameColors(base.map((r) => ({ ...r, sanction: sanctioned.has(r.id) })));
}

export default function LeaderboardScreen() {
  const c = useColors();
  const params = useLocalSearchParams<{ subject?: string }>();
  const [subject, setSubject] = useState<string | null>(subjects.some((s) => s.slug === params.subject) ? params.subject! : null);
  const { session } = useAuth();
  const { data, error, loading, refreshing, refresh } = useLoad(() => loadBoard(subject), [subject]);
  const current = subjects.find((s) => s.slug === subject);

  return (
    <View style={{ flex: 1 }}>
      <TabHeader title={current ? `${current.icon} ${current.nameUa}` : "Лідерборд"} subtitle={current ? "XP у перевірених тестах з предмета" : "XP оновлюється після кожного валідного тесту"} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8, paddingBottom: 8 }}>
        <Chip label="🇺🇦 Україна" active={!subject} onPress={() => setSubject(null)} />
        {subjects.map((s) => <Chip key={s.slug} label={`${s.icon} ${s.nameUa}`} active={subject === s.slug} onPress={() => setSubject(s.slug)} />)}
      </ScrollView>
      {loading && !data ? (
        <Loading />
      ) : (
        <Screen refreshing={refreshing} onRefresh={refresh} contentStyle={{ gap: 8 }}>
          {error ? <ErrorBox message={error} onRetry={refresh} /> : null}
          {data && data.length === 0 ? <Empty icon="trophy-outline" title="Поки що ніхто не набрав XP" body="Стань першим у рейтингу." /> : null}
          {(data ?? []).map((row) => {
            const me = row.id === session?.user.id;
            const medal = row.rank === 1 ? "🥇" : row.rank === 2 ? "🥈" : row.rank === 3 ? "🥉" : null;
            return (
              <ListItem
                key={row.id}
                onPress={() => router.push(`/profile/${row.username}`)}
                left={<Text variant="h3" style={{ width: 34, textAlign: "center" }} color={c.accentSoftFg}>{medal ?? row.rank}</Text>}
                title={
                  <Text variant="h3" numberOfLines={1} color={row.nameColor ?? undefined} style={me ? { color: c.accent } : undefined}>
                    {row.display_name ?? row.username}{row.supporter ? " 💚" : ""}{row.sanction ? " 🤖" : ""}
                  </Text>
                }
                subtitle={`@${row.username} · ${row.tests} тестів${row.streak !== null ? ` · 🔥 ${row.streak}` : ""}`}
                right={
                  <View style={{ alignItems: "flex-end" }}>
                    <Text style={{ fontWeight: "900" }} color={c.amber}>{fmt(row.xp)}</Text>
                    <Text variant="small">XP</Text>
                  </View>
                }
              />
            );
          })}
        </Screen>
      )}
    </View>
  );
}
