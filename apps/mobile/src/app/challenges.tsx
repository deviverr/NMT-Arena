import { View } from "react-native";
import { router } from "expo-router";
import { Button, Card, Chip, Loading, ProgressBar, Row, Screen, Text } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { kyivDate, mondayOf } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import { useColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

async function load(userId: string | null) {
  const today = new Date().toISOString().slice(0, 10);
  const kyiv = kyivDate();
  const weekStart = mondayOf(kyiv);
  const [challenge, quests] = await Promise.all([
    supabase.from("daily_challenges").select("title_ua, description_ua, min_score_percent, xp_reward, bonus_xp_for_first, subjects(name_ua, icon)").in("date", [kyiv, today]).order("date", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("quests").select("id, slug, title_ua, description_ua, emoji, quest_type, xp_reward").eq("is_active", true).order("quest_type")
  ]);
  let progress = new Map<number, { progress: number | null; goal: number; is_completed: boolean | null }>();
  let done = false;
  if (userId) {
    const [p, completion] = await Promise.all([
      supabase.from("user_quest_progress").select("quest_id, progress, goal, is_completed").eq("user_id", userId).in("period_start", [kyiv, today, weekStart]),
      supabase.from("daily_challenge_completions").select("id, daily_challenges!inner(date)").eq("user_id", userId).in("daily_challenges.date", [kyiv, today]).limit(1).maybeSingle()
    ]);
    progress = new Map((p.data ?? []).map((row) => [row.quest_id, row]));
    done = Boolean(completion.data);
  }
  return {
    challenge: challenge.data as unknown as { title_ua: string; description_ua: string; min_score_percent: number; xp_reward: number; bonus_xp_for_first: number | null; subjects: { name_ua: string; icon: string } | null } | null,
    quests: quests.data ?? [],
    progress,
    done
  };
}

export default function ChallengesScreen() {
  const c = useColors();
  const { session } = useAuth();
  const { data, loading, refreshing, refresh } = useLoad(() => load(session?.user.id ?? null), [session?.user.id]);
  if (loading && !data) return <Loading />;
  const ch = data?.challenge;
  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Text variant="muted">Щоденні завдання тримають темп, тижневі квести дають великий бонус.</Text>
      {ch ? (
        <Card tone="accent">
          <Text variant="small" color={c.amber}>{new Date().toLocaleDateString("uk-UA")}{ch.subjects ? ` · ${ch.subjects.icon} ${ch.subjects.name_ua}` : ""}</Text>
          <Text variant="h2">{ch.title_ua}</Text>
          <Text variant="muted">{ch.description_ua}</Text>
          <Text variant="small" color={c.accent}>Вимога: {Number(ch.min_score_percent)}%+ · Нагорода: {ch.xp_reward} XP{ch.bonus_xp_for_first ? `, перший +${ch.bonus_xp_for_first} XP` : ""}</Text>
          {data?.done ? <Chip label="✅ Виконано" /> : <Button title="Прийняти виклик" icon="play" onPress={() => router.push("/train")} />}
        </Card>
      ) : null}
      {(data?.quests ?? []).map((q) => {
        const p = data?.progress.get(q.id);
        const goal = p?.goal ?? 1;
        const current = Math.min(p?.progress ?? 0, goal);
        const complete = Boolean(p?.is_completed);
        return (
          <Card key={q.slug}>
            <Row gap={12} style={{ alignItems: "flex-start" }}>
              <Text style={{ fontSize: 32 }}>{q.emoji}</Text>
              <View style={{ flex: 1, gap: 4 }}>
                <Text variant="label" color={c.accent}>{q.quest_type === "daily" ? "Щоденний" : "Тижневий"}</Text>
                <Text variant="h3">{q.title_ua}{complete ? " ✅" : ""}</Text>
                <Text variant="muted">{q.description_ua}</Text>
                <ProgressBar percent={(current / goal) * 100} />
                <Text variant="small">{current} / {goal}</Text>
              </View>
              <Chip label={`+${q.xp_reward} XP`} bg={c.amberSoft} color={c.amber} />
            </Row>
          </Card>
        );
      })}
      {!session ? <Text variant="muted">Увійди, щоб відстежувати свій прогрес у квестах.</Text> : null}
    </Screen>
  );
}
