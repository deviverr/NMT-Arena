import { useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Button, Card, CardTitle, Empty, ErrorBox, Input, Loading, Notice, Row, Screen, Select, Text } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { useColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";
import { subjects } from "@/lib/subjects";

type Lite = { username: string; display_name: string | null } | null;
type Duel = {
  id: string;
  challenger_id: string;
  opponent_id: string;
  status: string;
  challenger_score_percent: number | null;
  opponent_score_percent: number | null;
  winner_id: string | null;
  coin_reward: number;
  expires_at: string | null;
  challenger: Lite;
  opponent: Lite;
  subject: { name_ua: string } | null;
};

async function loadDuels() {
  const { data, error } = await supabase
    .from("duels")
    .select("id, challenger_id, opponent_id, status, challenger_score_percent, opponent_score_percent, winner_id, coin_reward, expires_at, challenger:profiles!duels_challenger_id_fkey(username, display_name), opponent:profiles!duels_opponent_id_fkey(username, display_name), subject:subjects(name_ua)")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as unknown as Duel[];
}

const name = (p: Lite) => (p ? p.display_name ?? p.username : "-");

export default function DuelsScreen() {
  const c = useColors();
  const params = useLocalSearchParams<{ opponent?: string }>();
  const { session } = useAuth();
  const me = session?.user.id ?? "";
  const { data, error, loading, refreshing, refresh, reload } = useLoad(loadDuels, [me]);
  const [opponent, setOpponent] = useState(params.opponent ?? "");
  const [subject, setSubject] = useState<string>(subjects[0].slug);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);

  async function run(key: string, action: () => Promise<unknown>, success?: string) {
    setBusy(key);
    setMessage(null);
    try {
      await action();
      if (success) setMessage({ text: success, ok: true });
      reload();
    } catch (err) {
      setMessage({ text: errorMessage(err), ok: false });
    } finally {
      setBusy(null);
    }
  }

  if (!session) return <Screen><Empty icon="flash-outline" title="Увійди, щоб викликати друзів на дуель" action={<Button title="Увійти" onPress={() => router.push("/login")} />} /></Screen>;
  if (loading && !data) return <Loading />;
  const duels = data ?? [];
  const incoming = duels.filter((d) => d.status === "pending" && d.opponent_id === me);
  const pending = duels.filter((d) => d.status === "pending" && d.challenger_id === me);
  const active = duels.filter((d) => d.status === "active");
  const finished = duels.filter((d) => d.status === "completed");

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Text variant="muted">Виклич друга на найкращий результат з предмета протягом 24 годин. Переможець отримує гривеньки.</Text>
      <Card>
        <CardTitle icon="flash">Новий виклик</CardTitle>
        <Input value={opponent} onChangeText={setOpponent} placeholder="Нікнейм суперника" autoCapitalize="none" autoCorrect={false} maxLength={32} />
        <Select value={subject} onChange={setSubject} options={subjects.map((s) => ({ value: s.slug, label: `${s.icon} ${s.nameUa}` }))} />
        <Button
          title="Викликати на дуель"
          busy={busy === "create"}
          disabled={opponent.trim().length < 3}
          onPress={() => void run("create", async () => { await api("/api/duels", { body: { opponent_username: opponent.trim(), subject_slug: subject } }); setOpponent(""); }, "Виклик надіслано")}
        />
        {message ? <Notice message={message.text} tone={message.ok ? "accent" : "danger"} /> : null}
      </Card>
      {error ? <ErrorBox message={error} onRetry={refresh} /> : null}

      {incoming.length > 0 ? <Text variant="h2">Виклики тобі</Text> : null}
      {incoming.map((d) => (
        <Card key={d.id}>
          <Text variant="h3">{name(d.challenger)} · {d.subject?.name_ua ?? "будь-який предмет"}</Text>
          <Row>
            <Button title="Прийняти" small style={{ flex: 1 }} busy={busy === d.id} onPress={() => void run(d.id, () => api(`/api/duels/${d.id}`, { method: "PATCH", body: { action: "accept" } }), "Дуель почалась — пройди тест з предмета за 24 години")} />
            <Button title="Відхилити" small variant="secondary" style={{ flex: 1 }} disabled={busy === d.id} onPress={() => void run(d.id, () => api(`/api/duels/${d.id}`, { method: "PATCH", body: { action: "decline" } }))} />
          </Row>
        </Card>
      ))}

      <Text variant="h2">Активні</Text>
      {active.length === 0 ? <Text variant="muted">Немає активних дуелей. Проходь тест із потрібного предмета, щоб зарахувати результат.</Text> : null}
      {active.map((d) => (
        <Card key={d.id}>
          <Text variant="h3">{name(d.challenger)} vs {name(d.opponent)} · {d.subject?.name_ua ?? "-"}</Text>
          <Text variant="small">{d.challenger_score_percent ?? "-"}% vs {d.opponent_score_percent ?? "-"}% · нагорода ₴{d.coin_reward}</Text>
          <Button title="Пройти тест" small icon="play" onPress={() => router.push("/train")} />
        </Card>
      ))}

      {pending.length > 0 ? <Text variant="h2">Очікують відповіді</Text> : null}
      {pending.map((d) => (
        <Card key={d.id}><Text>{name(d.opponent)} · {d.subject?.name_ua ?? "-"}</Text></Card>
      ))}

      {finished.length > 0 ? <Text variant="h2">Завершені</Text> : null}
      {finished.map((d) => (
        <Card key={d.id}>
          <Text variant="h3">{name(d.challenger)} {d.challenger_score_percent}% – {d.opponent_score_percent}% {name(d.opponent)}</Text>
          <Text variant="small" color={c.accent}>{d.winner_id ? `Переможець: ${d.winner_id === d.challenger_id ? name(d.challenger) : name(d.opponent)}` : "Нічия"}</Text>
        </Card>
      ))}
    </Screen>
  );
}
