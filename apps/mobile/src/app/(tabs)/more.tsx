import { Alert, View } from "react-native";
import { router, type Href } from "expo-router";
import { rankProgress } from "@nmt-arena/shared";
import { TabHeader } from "@/components/tab-header";
import { Avatar, Button, Card, Icon, ListItem, ProgressBar, Row, Screen, Text, type IconName } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { fmt } from "@/lib/format";
import { openSitePage } from "@/lib/links";
import { useColors } from "@/lib/theme";

type Item = { label: string; icon: IconName; href?: Href; site?: string; auth?: boolean };

const PLAY: Item[] = [
  { label: "Виклики та квести", icon: "calendar-outline", href: "/challenges" },
  { label: "Дуелі", icon: "flash-outline", href: "/duels", auth: true },
  { label: "Друзі", icon: "people-outline", href: "/friends", auth: true },
  { label: "Групи та класи", icon: "school-outline", href: "/groups" },
  { label: "Сезони", icon: "sparkles-outline", href: "/seasons" },
  { label: "Бейджі", icon: "ribbon-outline", href: "/badges" },
  { label: "Статистика", icon: "stats-chart-outline", href: "/stats" },
  { label: "Інвентар", icon: "briefcase-outline", href: "/inventory", auth: true }
];

const INFO: Item[] = [
  { label: "Ресурси НМТ", icon: "book-outline", site: "/resources" },
  { label: "Чесна гра", icon: "shield-checkmark-outline", site: "/fair-play" },
  { label: "Питання та відповіді", icon: "help-circle-outline", site: "/faq" },
  { label: "Про НМТ Арену", icon: "information-circle-outline", site: "/about" },
  { label: "Підтримка", icon: "chatbubbles-outline", site: "/support" },
  { label: "Умови використання", icon: "document-text-outline", site: "/terms" },
  { label: "Політика конфіденційності", icon: "lock-closed-outline", site: "/privacy-policy" }
];

export default function MoreScreen() {
  const c = useColors();
  const { session, me, signOut } = useAuth();

  function open(item: Item) {
    if (item.site) return openSitePage(item.site, item.label);
    if (item.auth && !session) return router.push("/login");
    if (item.href) router.push(item.href);
  }

  const rank = me ? rankProgress(me.total_xp) : null;
  return (
    <View style={{ flex: 1 }}>
      <TabHeader title="Профіль" />
      <Screen>
        {me ? (
          <Card onPress={() => router.push(`/profile/${me.username}`)}>
            <Row gap={12}>
              <Avatar name={me.display_name || me.username} uri={me.avatar_url} size={60} />
              <View style={{ flex: 1 }}>
                <Text variant="h2" numberOfLines={1}>{me.display_name || me.username}</Text>
                <Text variant="small">@{me.username} · рівень {me.level}</Text>
                {rank ? <Text variant="small" color={c.accent}>{rank.current.emoji} {rank.current.name}</Text> : null}
              </View>
              <Icon name="chevron-forward" color={c.subtle} />
            </Row>
            <ProgressBar percent={me.level_progress?.percent ?? 0} />
            <Row style={{ justifyContent: "space-between" }}>
              <Text variant="small">{fmt(me.total_xp)} XP</Text>
              <Text variant="small">🔥 {me.current_streak} · ₴ {fmt(me.coin_balance)} · {me.tests_completed} тестів</Text>
            </Row>
            {me.active_sanction ? <Text variant="small" color={c.danger}>🤖 Діє обмеження чесної гри</Text> : null}
          </Card>
        ) : (
          <Card style={{ gap: 10 }}>
            <Text variant="h2">Увійди в НМТ Арену</Text>
            <Text variant="muted">Зберігай XP, стріки, бейджі й змагайся з друзями.</Text>
            <Button title="Увійти" icon="log-in-outline" onPress={() => router.push("/login")} />
            <Button title="Створити акаунт" variant="secondary" onPress={() => router.push({ pathname: "/login", params: { mode: "signup" } })} />
          </Card>
        )}

        <Text variant="label">Гра</Text>
        <View style={{ gap: 8 }}>
          {PLAY.map((item) => <ListItem key={item.label} left={<Icon name={item.icon} color={c.accent} />} title={item.label} chevron onPress={() => open(item)} />)}
        </View>

        {session ? (
          <>
            <Text variant="label">Акаунт</Text>
            <View style={{ gap: 8 }}>
              <ListItem left={<Icon name="create-outline" color={c.accent} />} title="Редагувати профіль" chevron onPress={() => router.push("/profile/edit")} />
              <ListItem left={<Icon name="settings-outline" color={c.accent} />} title="Налаштування" chevron onPress={() => router.push("/settings")} />
              <ListItem left={<Icon name="notifications-outline" color={c.accent} />} title="Сповіщення" chevron onPress={() => router.push("/notifications")} />
            </View>
          </>
        ) : null}

        <Text variant="label">Інформація</Text>
        <View style={{ gap: 8 }}>
          {INFO.map((item) => <ListItem key={item.label} left={<Icon name={item.icon} color={c.accent} />} title={item.label} chevron onPress={() => open(item)} />)}
        </View>

        {session ? (
          <Button
            title="Вийти"
            variant="secondary"
            icon="log-out-outline"
            onPress={() =>
              Alert.alert("Вийти з акаунта?", undefined, [
                { text: "Скасувати", style: "cancel" },
                { text: "Вийти", style: "destructive", onPress: () => void signOut() }
              ])
            }
          />
        ) : null}
      </Screen>
    </View>
  );
}
