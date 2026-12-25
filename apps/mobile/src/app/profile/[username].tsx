import { useState } from "react";
import { Alert, Share, View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { badges, getBadgeProgress, rankProgress, usernameLike } from "@nmt-arena/shared";
import { Avatar, Button, Card, Chip, Empty, ErrorBox, Loading, Notice, ProgressBar, Row, Screen, Stat, Text } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { swatch } from "@/lib/cosmetics";
import { fmt, formatDate } from "@/lib/format";
import { siteUrl } from "@/lib/links";
import { supabase } from "@/lib/supabase";
import { useColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

type Relation = { kind: "none" } | { kind: "outgoing" | "incoming" | "friends"; id: string };

async function loadProfile(username: string, myId: string | null) {
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id, username, display_name, avatar_url, bio, total_xp, current_rank, current_streak, longest_streak, tests_completed, supporter_until")
    .ilike("username", usernameLike(username))
    .maybeSingle();
  if (error) throw error;
  if (!profile) return null;
  const own = myId === profile.id;
  const [sessions, userBadges, loadout, sanctions, pair, dashboard, place] = await Promise.all([
    supabase.from("test_sessions").select("id, created_at, score, total_questions, xp_earned, time_spent_seconds, subjects(name_ua, icon)").eq("user_id", profile.id).order("created_at", { ascending: false }).limit(8),
    supabase.from("user_badges").select("badge_definitions(slug)").eq("user_id", profile.id),
    supabase.from("profile_loadout").select("name_color_id, avatar_frame_id, flair_id").eq("user_id", profile.id).maybeSingle(),
    supabase.from("active_sanctions").select("kind, expires_at").eq("user_id", profile.id).order("expires_at", { ascending: false, nullsFirst: true }).limit(1),
    myId && !own
      ? supabase.from("friends").select("id, requester_id, addressee_id, status").or(`and(requester_id.eq.${myId},addressee_id.eq.${profile.id}),and(requester_id.eq.${profile.id},addressee_id.eq.${myId})`)
      : Promise.resolve({ data: null }),
    // Own profile: badge progress needs private counters, which the dashboard API computes.
    own ? api<{ badges: { slug: string; earned_at: string | null; progress?: { current: number; goal: number; percent: number } }[] }>("/api/extension/dashboard").catch(() => null) : Promise.resolve(null),
    // The database refuses these two to guests, and a refused column fails the whole query.
    myId ? supabase.from("profiles").select("school, city").eq("id", profile.id).maybeSingle() : Promise.resolve({ data: null })
  ]);
  const ids = [loadout.data?.name_color_id, loadout.data?.avatar_frame_id, loadout.data?.flair_id].filter((id): id is number => typeof id === "number");
  const worn = ids.length ? (await supabase.from("cosmetics").select("id, type, css_value").in("id", ids)).data ?? [] : [];
  const css = (type: string, id: number | null | undefined) => worn.find((w) => w.id === id && w.type === type)?.css_value ?? null;

  let relation: Relation | null = null;
  if (myId && !own) {
    const row = (pair.data ?? [])[0] as { id: string; requester_id: string; status: string | null } | undefined;
    relation = !row ? { kind: "none" } : row.status === "accepted" ? { kind: "friends", id: row.id } : row.requester_id === myId ? { kind: "outgoing", id: row.id } : { kind: "incoming", id: row.id };
  }
  const earned = new Set((userBadges.data ?? []).map((b) => (b as { badge_definitions: { slug: string } | null }).badge_definitions?.slug).filter(Boolean));
  const progress = new Map((dashboard?.badges ?? []).map((b) => [b.slug, b.progress]));
  return {
    profile,
    school: place.data?.school ?? null,
    city: place.data?.city ?? null,
    own,
    relation,
    sessions: (sessions.data ?? []) as unknown as { id: string; created_at: string | null; score: number; total_questions: number; xp_earned: number; time_spent_seconds: number; subjects: { name_ua: string; icon: string } | null }[],
    earned,
    progress,
    sanction: sanctions.data?.[0] ?? null,
    supporter: !!profile.supporter_until && Date.parse(profile.supporter_until) > Date.now(),
    nameColor: swatch(css("name_color", loadout.data?.name_color_id)),
    frame: css("avatar_frame", loadout.data?.avatar_frame_id),
    flair: css("flair", loadout.data?.flair_id)
  };
}

export default function ProfileScreen() {
  const c = useColors();
  const params = useLocalSearchParams<{ username: string }>();
  const { session, me } = useAuth();
  const username = params.username === "me" ? me?.username ?? "" : params.username ?? "";
  const { data, error, loading, refreshing, refresh, reload } = useLoad(() => (username ? loadProfile(username, session?.user.id ?? null) : Promise.resolve(null)), [username, session?.user.id]);

  if (loading && !data) return <Loading />;
  if (error && !data) return <Screen><ErrorBox message={error} onRetry={refresh} /></Screen>;
  if (!data) return <Screen><Empty icon="person-outline" title="Профіль не знайдено" /></Screen>;
  const p = data.profile;
  const rank = rankProgress(p.total_xp);
  const supporter = data.supporter;

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={{ title: `@${p.username}` }} />
      {data.own && data.sanction ? (
        <Card tone="danger">
          <Text variant="h3" color={c.danger}>Діє обмеження чесної гри</Text>
          <Text variant="muted">
            Система чесної гри виявила ознаки використання ШІ або сторонньої допомоги. Позначку 🤖 бачать інші учасники й вчителі; поки вона діє, чисті сесії дають половину XP і не дають гривеньок.
            {data.sanction.expires_at ? ` Діє до ${formatDate(data.sanction.expires_at, true)}.` : ""} Якщо це помилка — напиши на support@nmt-arena.fun.
          </Text>
        </Card>
      ) : null}
      <Card style={{ alignItems: "center", gap: 10 }}>
        <Avatar name={p.username} uri={p.avatar_url} size={104} frame={data.frame} />
        <Text variant="title" color={data.nameColor ?? undefined} style={{ textAlign: "center" }}>
          {p.display_name ?? p.username}{data.flair ? ` ${data.flair}` : ""}
        </Text>
        <Text variant="muted">@{p.username}</Text>
        {p.bio ? <Text style={{ textAlign: "center" }}>{p.bio}</Text> : null}
        <Row style={{ flexWrap: "wrap", justifyContent: "center" }}>
          <Chip label={`${rank.current.emoji} ${rank.current.name}`} />
          {supporter ? <Chip label="💚 Підтримує проєкт" /> : null}
          {data.sanction ? <Chip label="🤖 Підозра на ШІ" bg={c.dangerSoft} color={c.danger} /> : null}
          {data.school ? <Chip label={data.school} bg={c.inset} color={c.fg} /> : null}
          {data.city ? <Chip label={data.city} bg={c.inset} color={c.fg} /> : null}
        </Row>
        <View style={{ alignSelf: "stretch", gap: 4 }}>
          <ProgressBar percent={rank.percent} />
          <Text variant="small">{rank.next ? `${fmt(rank.remaining)} XP до «${rank.next.name}»` : "Максимальний ранг"}</Text>
        </View>
        {data.relation ? <FriendButton username={p.username} relation={data.relation} onChange={reload} /> : null}
        {data.own ? (
          <Row>
            <Button title="Редагувати" variant="secondary" small onPress={() => router.push("/profile/edit")} />
            <Button title="Налаштування" variant="secondary" small onPress={() => router.push("/settings")} />
          </Row>
        ) : null}
        <Button title="Поділитися" icon="share-outline" variant="ghost" small onPress={() => void Share.share({ message: siteUrl(`/profile/${p.username}`) })} />
      </Card>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        <Stat label="Усього XP" value={fmt(p.total_xp)} />
        <Stat label="Тестів" value={fmt(p.tests_completed)} />
        <Stat label="Кращий стрік" value={fmt(p.longest_streak)} />
        <Stat label="Поточний стрік" value={fmt(p.current_streak)} />
      </View>

      <Text variant="h2">Бейджі</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {badges.map((b) => {
          const earned = data.earned.has(b.slug);
          const prog = data.progress.get(b.slug) ?? (data.own ? getBadgeProgress(b.slug, { ...p, inventory_count: 0, duel_wins: 0, coin_only_cosmetics_total: 0, coin_only_cosmetics_owned: 0 }) : null);
          return (
            <Card key={b.slug} tone={earned ? "accent" : undefined} style={{ width: "31%", padding: 10, opacity: earned ? 1 : 0.6 }}>
              <Text style={{ fontSize: 26 }}>{b.emoji}</Text>
              <Text variant="small" color={c.fg} numberOfLines={2}>{b.nameUa}</Text>
              {!earned && prog ? <ProgressBar percent={prog.percent} height={5} /> : null}
            </Card>
          );
        })}
      </View>

      <Text variant="h2">Останні сесії</Text>
      {data.sessions.length === 0 ? <Text variant="muted">Ще немає пройдених тестів.</Text> : null}
      {data.sessions.map((s) => (
        <Card key={s.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12 }}>
          <Text style={{ fontSize: 24 }}>{s.subjects?.icon ?? "📝"}</Text>
          <View style={{ flex: 1 }}>
            <Text variant="h3">{s.subjects?.name_ua ?? "НМТ"}</Text>
            <Text variant="small">{formatDate(s.created_at)} · {Math.round(s.time_spent_seconds / 60)} хв</Text>
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={{ fontWeight: "900" }}>{s.score}/{s.total_questions}</Text>
            <Text variant="small" color={c.accent}>+{s.xp_earned} XP</Text>
          </View>
        </Card>
      ))}
    </Screen>
  );
}

function FriendButton({ username, relation, onChange }: { username: string; relation: Relation; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  async function run(action: () => Promise<unknown>, success?: string) {
    setBusy(true);
    setMessage(null);
    try {
      await action();
      if (success) setMessage({ text: success, ok: true });
      onChange();
    } catch (err) {
      setMessage({ text: errorMessage(err), ok: false });
    } finally {
      setBusy(false);
    }
  }
  const id = relation.kind === "none" ? null : relation.id;
  return (
    <View style={{ alignSelf: "stretch", gap: 6 }}>
      {relation.kind === "none" ? <Button title="Додати в друзі" icon="person-add-outline" busy={busy} onPress={() => void run(() => api("/api/friends", { body: { username } }), "Запит надіслано")} /> : null}
      {relation.kind === "outgoing" ? <Button title="Запит надіслано · скасувати" variant="secondary" busy={busy} onPress={() => void run(() => api(`/api/friends/${id}`, { method: "DELETE" }))} /> : null}
      {relation.kind === "incoming" ? (
        <Row>
          <Button title="Прийняти" style={{ flex: 1 }} busy={busy} onPress={() => void run(() => api(`/api/friends/${id}`, { method: "PATCH", body: { action: "accept" } }))} />
          <Button title="Відхилити" variant="secondary" style={{ flex: 1 }} disabled={busy} onPress={() => void run(() => api(`/api/friends/${id}`, { method: "PATCH", body: { action: "decline" } }))} />
        </Row>
      ) : null}
      {relation.kind === "friends" ? (
        <Row>
          <Button title="Друзі ✓" variant="secondary" style={{ flex: 1 }} onPress={() => undefined} disabled />
          <Button title="Дуель" icon="flash" style={{ flex: 1 }} onPress={() => router.push({ pathname: "/duels", params: { opponent: username } })} />
          <Button
            title="Видалити"
            variant="ghost"
            disabled={busy}
            onPress={() =>
              Alert.alert(`Видалити @${username} з друзів?`, undefined, [
                { text: "Скасувати", style: "cancel" },
                { text: "Видалити", style: "destructive", onPress: () => void run(() => api(`/api/friends/${id}`, { method: "DELETE" })) }
              ])
            }
          />
        </Row>
      ) : null}
      {message ? <Notice message={message.text} tone={message.ok ? "accent" : "danger"} /> : null}
    </View>
  );
}
