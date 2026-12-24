import { View } from "react-native";
import { router } from "expo-router";
import { testKeyToUrl } from "@nmt-arena/shared";
import { TabHeader } from "@/components/tab-header";
import { Button, Card, CardTitle, ListItem, Row, Screen, Text } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { fmt, kyivDate } from "@/lib/format";
import { useLoad } from "@/lib/use-load";
import { supabase } from "@/lib/supabase";
import { useColors } from "@/lib/theme";
import { openTrainer } from "@/lib/links";
import { SUBJECT_ZNO_URL, ZNO_HOME, subjects } from "@/lib/subjects";

async function loadTrain() {
  const today = kyivDate();
  const [popular, subjectRows, challenge] = await Promise.all([
    supabase.from("tests").select("key, title, question_count, attempts_count, subject_id").eq("source_site", "zno.osvita.ua").order("attempts_count", { ascending: false }).limit(12),
    supabase.from("subjects").select("id, slug"),
    supabase.from("daily_challenges").select("title_ua, description_ua, min_score_percent, xp_reward, subjects(slug, name_ua, icon)").eq("date", today).maybeSingle()
  ]);
  const slugById = new Map((subjectRows.data ?? []).map((s) => [s.id, s.slug]));
  return {
    popular: (popular.data ?? []).filter((t) => /^[a-z-]+\/\d+$/.test(t.key)).map((t) => ({ ...t, slug: t.subject_id ? slugById.get(t.subject_id) ?? null : null })),
    challenge: challenge.data as unknown as { title_ua: string; description_ua: string; min_score_percent: number; xp_reward: number; subjects: { slug: string; name_ua: string; icon: string } | null } | null
  };
}

export default function TrainScreen() {
  const c = useColors();
  const { session } = useAuth();
  const { data, refreshing, refresh } = useLoad(loadTrain, []);

  return (
    <View style={{ flex: 1 }}>
      <TabHeader title="Тренування" subtitle="Реальні пробні тести НМТ з zno.osvita.ua" />
      <Screen refreshing={refreshing} onRefresh={refresh}>
        {!session ? (
          <Card tone="coin" style={{ gap: 10 }}>
            <Text style={{ fontWeight: "800" }}>Увійди, щоб тести приносили XP, гривеньки й стрік.</Text>
            <Button title="Увійти" icon="log-in-outline" onPress={() => router.push("/login")} />
          </Card>
        ) : null}

        {data?.challenge ? (
          <Card tone="accent">
            <CardTitle icon="calendar" color={c.amber}>Виклик дня</CardTitle>
            <Text variant="h3">{data.challenge.title_ua}</Text>
            <Text variant="muted">{data.challenge.description_ua}</Text>
            <Text variant="small" color={c.accent}>{Number(data.challenge.min_score_percent)}%+ · +{data.challenge.xp_reward} XP</Text>
            <Button
              title={data.challenge.subjects ? `${data.challenge.subjects.icon} ${data.challenge.subjects.name_ua}` : "Обрати тест"}
              icon="play"
              onPress={() => openTrainer(SUBJECT_ZNO_URL[data.challenge?.subjects?.slug ?? ""] ?? ZNO_HOME)}
            />
          </Card>
        ) : null}

        <Text variant="h2">Предмети</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {subjects.map((s) => (
            <Card key={s.slug} style={{ width: "48%", minHeight: 96, justifyContent: "space-between" }} onPress={() => openTrainer(SUBJECT_ZNO_URL[s.slug] ?? ZNO_HOME)}>
              <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: s.color, alignItems: "center", justifyContent: "center" }}>
                <Text style={{ fontSize: 22 }}>{s.icon}</Text>
              </View>
              <Text variant="h3" numberOfLines={2}>{s.nameUa}</Text>
            </Card>
          ))}
        </View>

        {data && data.popular.length > 0 ? (
          <>
            <Text variant="h2">Популярні тести</Text>
            {data.popular.map((t) => {
              const subject = subjects.find((s) => s.slug === t.slug);
              return (
                <ListItem
                  key={t.key}
                  left={<Text style={{ fontSize: 24 }}>{subject?.icon ?? "📝"}</Text>}
                  title={t.title || `${subject?.nameUa ?? "ЗНО"} · тест ${t.key.split("/")[1]}`}
                  subtitle={`${t.question_count ? `${t.question_count} завдань · ` : ""}${fmt(t.attempts_count)} спроб`}
                  chevron
                  onPress={() => openTrainer(testKeyToUrl(t.key))}
                />
              );
            })}
          </>
        ) : null}

        <Card>
          <CardTitle icon="shield-checkmark">Чесна гра</CardTitle>
          <Text variant="muted">
            Під час тесту застосунок рахує лише відволікання (вихід із застосунку, вставлення тексту) — без вмісту сторінки, натискань чи буфера обміну. Використання ШІ зменшує XP або анулює сесію.
          </Text>
          <Row>
            <Button title="Правила" variant="ghost" small onPress={() => router.push({ pathname: "/web", params: { path: "/fair-play", title: "Чесна гра" } })} />
            <Button title="Усі тести ZNO" variant="ghost" small onPress={() => openTrainer(ZNO_HOME)} />
          </Row>
        </Card>
      </Screen>
    </View>
  );
}
