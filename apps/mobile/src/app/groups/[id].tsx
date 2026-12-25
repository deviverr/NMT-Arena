import { useState } from "react";
import { Alert, Share, View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { rankLabel } from "@nmt-arena/shared";
import { Button, Card, CardTitle, Empty, ErrorBox, ListItem, Loading, Notice, Row, Screen, Text } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { fmt, formatDate } from "@/lib/format";
import { goBack, siteUrl } from "@/lib/links";
import { supabase } from "@/lib/supabase";
import { useColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

type Member = { role: string | null; profiles: { id: string; username: string; display_name: string | null; total_xp: number } | null };
type ReportRow = { user_id: string; username: string; display_name: string | null; tests_last_30d: number; flagged_last_30d: number; avg_integrity: number | null; active_sanction: string | null; sanction_expires_at: string | null };

async function loadGroup(id: string, userId: string | null) {
  const { data: group, error } = await supabase.from("groups").select("id, name, description, group_type, member_count, owner_id, privacy, join_mode").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!group) return null;
  const { data: raw } = await supabase.from("group_members").select("role, profiles(id, username, display_name, total_xp)").eq("group_id", id);
  const members = ((raw ?? []) as unknown as Member[]).filter((m) => m.profiles).sort((a, b) => b.profiles!.total_xp - a.profiles!.total_xp);
  const isMember = Boolean(userId && members.some((m) => m.profiles!.id === userId));
  const isOwner = userId === group.owner_id;
  const isAdmin = isOwner || Boolean(userId && members.some((m) => m.profiles!.id === userId && m.role === "admin"));
  const [code, report, sanctions, requests] = await Promise.all([
    isMember ? supabase.rpc("group_invite_code", { p_group_id: id }) : Promise.resolve({ data: null }),
    isAdmin ? supabase.rpc("group_integrity_report", { p_group_id: id }) : Promise.resolve({ data: null }),
    members.length ? supabase.from("active_sanctions").select("user_id").in("user_id", members.map((m) => m.profiles!.id)) : Promise.resolve({ data: [] }),
    isOwner ? supabase.from("group_join_requests").select("id, profiles(username, display_name)").eq("group_id", id).eq("status", "pending") : Promise.resolve({ data: [] })
  ]);
  return {
    group,
    members,
    isMember,
    isOwner,
    isAdmin,
    inviteCode: (code.data as string | null) ?? null,
    report: (report.data ?? []) as ReportRow[],
    sanctioned: new Set(((sanctions.data ?? []) as { user_id: string }[]).map((s) => s.user_id)),
    requests: (requests.data ?? []) as unknown as { id: string; profiles: { username: string; display_name: string | null } | null }[]
  };
}

export default function GroupScreen() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const { data, error, loading, refreshing, refresh, reload } = useLoad(() => loadGroup(id!, session?.user.id ?? null), [id, session?.user.id]);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  async function run(key: string, action: () => Promise<unknown>, after?: () => void) {
    setBusy(key);
    setProblem(null);
    try {
      await action();
      if (after) after();
      else reload();
    } catch (err) {
      setProblem(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  const confirm = (title: string, text: string, button: string, key: string, action: () => Promise<unknown>) =>
    Alert.alert(title, text, [{ text: "Скасувати", style: "cancel" }, { text: button, style: "destructive", onPress: () => void run(key, action) }]);

  if (loading && !data) return <Loading />;
  if (error && !data) return <Screen><ErrorBox message={error} onRetry={refresh} /></Screen>;
  if (!data) return <Screen><Empty icon="school-outline" title="Групу не знайдено" /></Screen>;
  const g = data.group;

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={{ title: g.name }} />
      <Card>
        <Text variant="title">{g.name}</Text>
        {g.description ? <Text variant="muted">{g.description}</Text> : null}
        <Text variant="small">{g.member_count ?? data.members.length} учасник(ів) · {g.privacy === "private" ? "Приватна" : "Публічна"} · {g.join_mode === "approval" ? "вступ через підтвердження" : "вступ за кодом"}</Text>
        {data.inviteCode ? (
          <Card tone="accent" style={{ alignItems: "center" }}>
            <Text variant="label">Код запрошення</Text>
            <Text variant="title" selectable style={{ letterSpacing: 4, fontFamily: "Menlo" }}>{data.inviteCode}</Text>
            <Button title="Поділитися" icon="share-outline" variant="ghost" small onPress={() => void Share.share({ message: `Приєднуйся до групи «${g.name}» у НМТ Арені: ${siteUrl(`/groups?code=${data.inviteCode}`)} (код ${data.inviteCode})` })} />
            {data.isOwner ? <Button title="Новий код" variant="ghost" small busy={busy === "code"} onPress={() => confirm("Створити новий код?", "Старий код і посилання перестануть працювати.", "Створити", "code", () => api(`/api/groups/${g.id}/code`, { body: {} }))} /> : null}
          </Card>
        ) : null}
        {data.isMember ? (
          <Button
            title="Вийти з групи"
            variant="secondary"
            small
            busy={busy === "leave"}
            onPress={() =>
              Alert.alert("Вийти з групи?", undefined, [
                { text: "Скасувати", style: "cancel" },
                { text: "Вийти", style: "destructive", onPress: () => void run("leave", () => api(`/api/groups/${g.id}/leave`, { body: {} }), () => goBack("/groups")) }
              ])
            }
          />
        ) : null}
        {problem ? <Notice message={problem} tone="danger" /> : null}
      </Card>

      {data.requests.length > 0 ? (
        <Card>
          <CardTitle icon="mail-unread-outline">Запити на вступ</CardTitle>
          {data.requests.map((r) => (
            <Row key={r.id} style={{ justifyContent: "space-between" }}>
              <Text variant="h3" style={{ flex: 1 }}>{r.profiles?.display_name ?? r.profiles?.username ?? "Користувач"}</Text>
              <Button title="Прийняти" small busy={busy === r.id} onPress={() => void run(r.id, () => api("/api/groups/requests", { method: "PATCH", body: { request_id: r.id, action: "accept" } }))} />
              <Button title="✕" small variant="secondary" disabled={busy === r.id} onPress={() => void run(r.id, () => api("/api/groups/requests", { method: "PATCH", body: { request_id: r.id, action: "decline" } }))} />
            </Row>
          ))}
        </Card>
      ) : null}

      <Text variant="h2">Рейтинг групи</Text>
      {data.members.map((m, i) => (
        <ListItem
          key={m.profiles!.id}
          left={<Text variant="h3" style={{ width: 28, textAlign: "center" }} color={c.accent}>{i + 1}</Text>}
          title={`${m.profiles!.display_name ?? m.profiles!.username}${data.sanctioned.has(m.profiles!.id) ? " 🤖" : ""}${m.role === "owner" ? " · власник" : ""}`}
          subtitle={rankLabel(m.profiles!.total_xp)}
          right={
            <Row gap={8}>
              <Text style={{ fontWeight: "900" }}>{fmt(m.profiles!.total_xp)} XP</Text>
              {data.isOwner && m.profiles!.id !== g.owner_id ? (
                <Button title="Вилучити" small variant="secondary" busy={busy === m.profiles!.id} onPress={() => confirm(`Вилучити ${m.profiles!.display_name ?? m.profiles!.username}?`, "Код запрошення зміниться, а повернутися можна буде лише за твоєю згодою.", "Вилучити", m.profiles!.id, () => api(`/api/groups/${g.id}/members`, { method: "DELETE", body: { user_id: m.profiles!.id } }))} />
              ) : null}
            </Row>
          }
          onPress={() => router.push(`/profile/${m.profiles!.username}`)}
        />
      ))}

      {data.isAdmin && data.report.length > 0 ? (
        <Card>
          <CardTitle icon="shield-checkmark">Звіт чесної гри</CardTitle>
          <Text variant="small">Останні 30 днів. Бачать лише власник і адміністратори групи. Позначки — автоматичні підказки, а не вирок: поговоріть з учнем.</Text>
          {data.report.map((r) => (
            <View key={r.user_id} style={{ borderTopWidth: 1, borderColor: c.line, paddingTop: 8, gap: 2 }}>
              <Text variant="h3">{r.display_name ?? r.username}</Text>
              <Text variant="small">
                Тестів: {Number(r.tests_last_30d)} · Підозрілих: <Text variant="small" color={Number(r.flagged_last_30d) > 0 ? c.amber : undefined}>{Number(r.flagged_last_30d)}</Text> · Чесність: {r.avg_integrity === null ? "—" : `${Number(r.avg_integrity)}/100`}
              </Text>
              {r.active_sanction ? <Text variant="small" color={c.danger}>🤖 {r.active_sanction === "cheating" ? "списування" : "підозра на ШІ"}{r.sanction_expires_at ? ` до ${formatDate(r.sanction_expires_at)}` : ""}</Text> : null}
            </View>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}
