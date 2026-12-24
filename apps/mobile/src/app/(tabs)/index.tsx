import { View } from "react-native";
import { router } from "expo-router";
import { badges, getLevel, levelProgress, rankProgress, ranks } from "@nmt-arena/shared";
import { TabHeader } from "@/components/tab-header";
import { Button, Card, CardTitle, Chip, ErrorBox, Icon, Loading, ProgressBar, Row, Screen, Text } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { daysLeft, fmt, kyivDate, mondayOf } from "@/lib/format";
import { useLoad } from "@/lib/use-load";
import { supabase } from "@/lib/supabase";
import { api } from "@/lib/api";
import { useColors } from "@/lib/theme";
import { subjects } from "@/lib/subjects";

export default function HomeScreen() {
  const { session } = useAuth();
  return (
    <View style={{ flex: 1 }}>
      <TabHeader title="НМТ Арена" />
      {session ? <Dashboard userId={session.user.id} /> : <Landing />}
    </View>
  );
}

async function loadDashboard(userId: string) {
  const today = kyivDate();
  const utcToday = new Date().toISOString().slice(0, 10);
  const weekStart = mondayOf(today);
  const [profile, challenge, completion, quests, questProgress, seasons, seasonProgress] = await Promise.all([
    supabase.rpc("get_my_profile").maybeSingle(),
    supabase
      .from("daily_challenges")
      .select("title_ua, description_ua, min_score_percent, xp_reward, subjects(name_ua, icon)")
      .in("date", [today, utcToday])
      .order("date", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.from("daily_challenge_completions").select("id, daily_challenges!inner(date)").eq("user_id", userId).in("daily_challenges.date", [today, utcToday]).limit(1).maybeSingle(),
    supabase.from("quests").select("id, slug, title_ua, emoji, quest_type, xp_reward").eq("is_active", true).order("quest_type"),
    supabase.from("user_quest_progress").select("quest_id, progress, goal, is_completed").eq("user_id", userId).in("period_start", [today, utcToday, weekStart]),
    supabase.from("seasons").select("id, name_ua, kind, ends_at").eq("is_active", true).order("kind", { ascending: false }),
    supabase.from("user_season_progress").select("season_id, xp_in_season").eq("user_id", userId)
  ]);
  if (profile.error) throw profile.error;
  const season = (seasons.data ?? []).find((s) => s.kind === "micro") ?? (seasons.data ?? [])[0] ?? null;
  const seasonXp = season ? Number((seasonProgress.data ?? []).find((r) => r.season_id === season.id)?.xp_in_season ?? 0) : 0;
  const tiers = season
    ? (await supabase.from("season_tiers").select("tier, xp_required").eq("season_id", season.id).eq("track", "free").order("xp_required")).data ?? []
    : [];
  const byQuest = new Map((questProgress.data ?? []).map((row) => [row.quest_id, row]));
  const questCards = (quests.data ?? [])
    .map((q) => {
      const p = byQuest.get(q.id);
      const goal = p?.goal ?? 1;
      const current = Math.min(p?.progress ?? 0, goal);
      return { ...q, goal, current, done: Boolean(p?.is_completed), percent: Math.round((current / goal) * 100) };
    })
    .sort((a, b) => Number(a.done) - Number(b.done))
    .slice(0, 3);
  const nextTier = tiers.find((t) => t.xp_required > seasonXp) ?? null;
  const prevTierXp = [...tiers].reverse().find((t) => t.xp_required <= seasonXp)?.xp_required ?? 0;
  return {
    profile: profile.data,
    today,
    challenge: challenge.data as unknown as { title_ua: string; description_ua: string; min_score_percent: number; xp_reward: number; subjects: { name_ua: string; icon: string } | null } | null,
    challengeDone: Boolean(completion.data),
    questCards,
    season,
    seasonXp,
    nextTier,
    tierPercent: nextTier ? Math.round(((seasonXp - prevTierXp) / Math.max(1, nextTier.xp_required - prevTierXp)) * 100) : 100
  };
}

function Dashboard({ userId }: { userId: string }) {
  const c = useColors();
  const { refreshMe } = useAuth();
  const { data, error, loading, refreshing, refresh } = useLoad(() => loadDashboard(userId), [userId]);
  if (loading && !data) return <Loading />;
  if (error && !data) return <Screen><ErrorBox message={error} onRetry={refresh} /></Screen>;
  if (!data?.profile) return <Loading />;
  const p = data.profile;
  const totalXp = p.total_xp ?? 0;
  const level = getLevel(totalXp);
  const lvl = levelProgress(totalXp);
  const rank = rankProgress(totalXp);
  const activeToday = p.last_active_date === data.today;
  const name = p.display_name || p.username || "гравцю";

  return (
    <Screen refreshing={refreshing} onRefresh={() => { void refresh(); void refreshMe(); }}>
      <View style={{ backgroundColor: c.brand, borderRadius: 24, padding: 18, gap: 12 }}>
        <Text color="rgba(255,255,255,0.85)" style={{ fontWeight: "800" }}>Привіт, {name}!</Text>
        <Text variant="title" color="#fff">{activeToday ? "Сьогодні ти вже в грі 💪" : "Готовий до нового тесту?"}</Text>
        <Text color="rgba(255,255,255,0.9)" style={{ fontWeight: "700" }}>
          {rank.current.emoji} {rank.current.name}
          {rank.next ? ` · ще ${fmt(rank.remaining)} XP до «${rank.next.name}»` : " · максимальний ранг"}
        </Text>
        <View style={{ backgroundColor: "rgba(255,255,255,0.15)", borderRadius: 16, padding: 12, gap: 6 }}>
          <Row style={{ justifyContent: "space-between" }}>
            <Text color="rgba(255,255,255,0.85)" style={{ fontWeight: "800" }}>Рівень</Text>
            <Text variant="number" color="#fff">{level}</Text>
          </Row>
          <ProgressBar percent={lvl.percent} color="#FCD34D" track="rgba(255,255,255,0.2)" />
          <Text variant="small" color="rgba(255,255,255,0.85)">{fmt(totalXp)} XP · ще {fmt(lvl.toNext)} до рівня {level + 1}</Text>
        </View>
        <Button title="Пройти тест" icon="play" variant="secondary" onPress={() => router.push("/train")} />
      </View>

      <Row gap={12} style={{ alignItems: "stretch" }}>
        <Card style={{ flex: 1 }}>
          <CardTitle icon="flame" color="#F97316">Стрік</CardTitle>
          <Text variant="number" style={{ fontSize: 34 }}>🔥 {p.current_streak ?? 0}</Text>
          <Text variant="small">{activeToday ? "Збережено на сьогодні" : "Пройди тест до півночі"}</Text>
          <Text variant="small" color={c.sky}>❄️ Заморозок: {p.streak_freezes ?? 0}</Text>
        </Card>
        <Card style={{ flex: 1 }} onPress={() => router.push("/challenges")}>
          <CardTitle icon="calendar" color={c.amber}>Виклик дня</CardTitle>
          {data.challenge ? (
            <>
              <Text variant="h3" numberOfLines={2}>{data.challenge.title_ua}</Text>
              <Text variant="small">{data.challenge.subjects ? `${data.challenge.subjects.icon} ${data.challenge.subjects.name_ua}` : "Будь-який предмет"}</Text>
              <Text variant="small" color={c.accent}>{data.challengeDone ? "✅ Виконано" : `${Number(data.challenge.min_score_percent)}%+ · +${data.challenge.xp_reward} XP`}</Text>
            </>
          ) : (
            <Text variant="muted">Сьогоднішній виклик ще готується.</Text>
          )}
        </Card>
      </Row>

      {(p.tests_completed ?? 0) === 0 ? (
        <Card tone="coin" onPress={() => router.push("/train")}>
          <CardTitle icon="bulb" color={c.coin}>Як це працює</CardTitle>
          <Text>Відкрий «Тренування», обери предмет і пройди пробний тест zno.osvita.ua прямо в застосунку — XP, гривеньки та стрік зарахуються автоматично.</Text>
        </Card>
      ) : null}

      <Card>
        <Row style={{ justifyContent: "space-between" }}>
          <CardTitle icon="flag">Квести</CardTitle>
          <Button title="Усі" variant="ghost" small onPress={() => router.push("/challenges")} />
        </Row>
        {data.questCards.length === 0 ? <Text variant="muted">Активних квестів немає.</Text> : null}
        {data.questCards.map((q) => (
          <Row key={q.slug} gap={10}>
            <Text style={{ fontSize: 24 }}>{q.emoji}</Text>
            <View style={{ flex: 1, gap: 4 }}>
              <Row style={{ justifyContent: "space-between" }}>
                <Text variant="h3" numberOfLines={1} style={[{ flex: 1 }, q.done && { textDecorationLine: "line-through", color: c.subtle }]}>{q.title_ua}</Text>
                <Text variant="small">{q.current}/{q.goal}</Text>
              </Row>
              <ProgressBar percent={q.percent} height={8} />
            </View>
          </Row>
        ))}
      </Card>

      <Card onPress={() => router.push("/seasons")}>
        <CardTitle icon="sparkles" color={c.violet}>Сезон</CardTitle>
        {data.season ? (
          <>
            <Row style={{ justifyContent: "space-between" }}>
              <Text variant="h3" style={{ flex: 1 }}>{data.season.name_ua}</Text>
              <Text variant="small">ще {daysLeft(data.season.ends_at)} дн.</Text>
            </Row>
            <ProgressBar percent={data.tierPercent} color={c.violet} />
            <Text variant="small">
              {fmt(data.seasonXp)} XP у сезоні
              {data.nextTier ? ` · до рівня ${data.nextTier.tier}: ${fmt(data.nextTier.xp_required - data.seasonXp)} XP` : " · усі нагороди відкрито 🎉"}
            </Text>
          </>
        ) : (
          <Text variant="muted">Новий сезон скоро стартує.</Text>
        )}
      </Card>

      <Row gap={10}>
        {[
          { href: "/duels", label: "Дуелі", icon: "flash" as const, color: "#F43F5E" },
          { href: "/friends", label: "Друзі", icon: "people" as const, color: c.sky },
          { href: "/groups", label: "Групи", icon: "school" as const, color: c.accent }
        ].map((item) => (
          <Card key={item.href} style={{ flex: 1, alignItems: "center", paddingVertical: 14 }} onPress={() => router.push(item.href as never)}>
            <Icon name={item.icon} size={24} color={item.color} />
            <Text variant="h3" style={{ fontSize: 14 }}>{item.label}</Text>
          </Card>
        ))}
      </Row>
    </Screen>
  );
}

function Landing() {
  const c = useColors();
  const { data: summary } = useLoad(() => api<{ stats: { players: number; sessions: number; badgesGiven: number } }>("/api/live-summary", { auth: false }).catch(() => null), []);
  const stats = summary?.stats;
  return (
    <Screen>
      <View style={{ backgroundColor: c.brand, borderRadius: 24, padding: 20, gap: 12 }}>
        <Chip label="🎓 Підготовка до НМТ у форматі гри" bg="rgba(255,255,255,0.18)" color="#fff" />
        <Text variant="title" color="#fff" style={{ fontSize: 32 }}>НМТ як арена прогресу</Text>
        <Text color="rgba(255,255,255,0.9)">Реальні тести ZNO.Osvita, автоматичний XP, гривеньки, бейджі й сезони в одному ігровому шарі.</Text>
        <Button title="Почати безкоштовно" variant="secondary" icon="arrow-forward" onPress={() => router.push({ pathname: "/login", params: { mode: "signup" } })} />
        <Button title="У мене вже є акаунт" variant="onBrand" onPress={() => router.push("/login")} />
      </View>
      {stats ? (
        <Row gap={10}>
          {[["Гравців", stats.players], ["Тестів", stats.sessions], ["Бейджів", stats.badgesGiven]].map(([label, value]) => (
            <Card key={String(label)} style={{ flex: 1, alignItems: "center" }}>
              <Text variant="number" style={{ fontSize: 20 }}>{fmt(Number(value ?? 0))}</Text>
              <Text variant="small">{label}</Text>
            </Card>
          ))}
        </Row>
      ) : null}
      <Text variant="h2">Як це працює</Text>
      {[
        ["1", "Обери предмет", "Відкрий «Тренування» і будь-який пробний тест НМТ."],
        ["2", "Проходь тест", "Знайомий zno.osvita.ua прямо в застосунку, з живим таймером."],
        ["3", "Заробляй XP", "Стріки, бейджі, виклики й ранги оновлюються автоматично."]
      ].map(([n, title, body]) => (
        <Card key={n} style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
          <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: c.brand, alignItems: "center", justifyContent: "center" }}>
            <Text variant="h2" color="#fff">{n}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="h3">{title}</Text>
            <Text variant="muted">{body}</Text>
          </View>
        </Card>
      ))}
      <Text variant="h2">Ранги</Text>
      {ranks.map((rank) => (
        <Card key={rank.name} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Text style={{ fontSize: 30 }}>{rank.emoji}</Text>
          <View style={{ flex: 1 }}>
            <Text variant="h3">{rank.name}</Text>
            <Text variant="small">Від {fmt(rank.threshold)} XP</Text>
          </View>
        </Card>
      ))}
      <Text variant="h2">Бейджі</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {badges.slice(0, 8).map((b) => (
          <Card key={b.slug} style={{ width: "48%" }}>
            <Text style={{ fontSize: 26 }}>{b.emoji}</Text>
            <Text variant="h3">{b.nameUa}</Text>
            <Text variant="small">{b.descriptionUa}</Text>
          </Card>
        ))}
      </View>
      <Row style={{ flexWrap: "wrap" }}>
        {subjects.map((s) => <Chip key={s.slug} label={`${s.icon} ${s.nameUa}`} bg={s.color} color="#fff" />)}
      </Row>
    </Screen>
  );
}
