import { useState } from "react";
import { Alert, Share } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Button, Card, CardTitle, Empty, ErrorBox, Input, ListItem, Loading, Notice, Row, Screen, Text } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { fmt } from "@/lib/format";
import { siteUrl } from "@/lib/links";
import { supabase } from "@/lib/supabase";
import { useLoad } from "@/lib/use-load";

type Person = { username: string; display_name: string | null; total_xp: number } | null;
type FriendRow = { id: string; requester_id: string; addressee_id: string; status: string | null; requester: Person; addressee: Person };

async function loadFriends(me: string) {
  const { data, error } = await supabase
    .from("friends")
    .select("id, requester_id, addressee_id, status, requester:profiles!friends_requester_id_fkey(username, display_name, total_xp), addressee:profiles!friends_addressee_id_fkey(username, display_name, total_xp)");
  if (error) throw error;
  const rows = (data ?? []) as unknown as FriendRow[];
  return {
    incoming: rows.filter((r) => r.status === "pending" && r.addressee_id === me),
    outgoing: rows.filter((r) => r.status === "pending" && r.requester_id === me),
    accepted: rows.filter((r) => r.status === "accepted")
  };
}

export default function FriendsScreen() {
  const params = useLocalSearchParams<{ invite?: string }>();
  const { session, me } = useAuth();
  const myId = session?.user.id ?? "";
  const { data, error, loading, refreshing, refresh, reload } = useLoad(() => loadFriends(myId), [myId]);
  const [username, setUsername] = useState(params.invite ?? "");
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);

  async function run(key: string, action: () => Promise<{ message?: string } | unknown>, success?: string) {
    setBusy(key);
    setMessage(null);
    try {
      const res = (await action()) as { message?: string } | undefined;
      setMessage(success || res?.message ? { text: res?.message ?? success ?? "", ok: true } : null);
      reload();
    } catch (err) {
      setMessage({ text: errorMessage(err), ok: false });
    } finally {
      setBusy(null);
    }
  }

  if (!session) return <Screen><Empty icon="people-outline" title="Увійди, щоб додавати друзів" action={<Button title="Увійти" onPress={() => router.push("/login")} />} /></Screen>;
  if (loading && !data) return <Loading />;

  const person = (p: Person) => (p ? `${p.display_name ?? p.username}` : "—");
  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Card>
        <CardTitle icon="person-add">Додати друга</CardTitle>
        <Input value={username} onChangeText={setUsername} placeholder="Нікнейм" autoCapitalize="none" autoCorrect={false} maxLength={32} />
        <Button
          title="Надіслати запит"
          busy={busy === "add"}
          disabled={username.trim().length < 3}
          onPress={() => void run("add", async () => { const r = await api<{ message?: string }>("/api/friends", { body: { username: username.trim() } }); setUsername(""); return r; }, "Запит надіслано")}
        />
        {me ? <Button title="Поділитися запрошенням" icon="share-outline" variant="ghost" small onPress={() => void Share.share({ message: `Додай мене в НМТ Арені: ${siteUrl(`/friends?invite=${me.username}`)}` })} /> : null}
        {message ? <Notice message={message.text} tone={message.ok ? "accent" : "danger"} /> : null}
      </Card>
      {error ? <ErrorBox message={error} onRetry={refresh} /> : null}

      {data && data.incoming.length > 0 ? (
        <>
          <Text variant="h2">Вхідні запити</Text>
          {data.incoming.map((f) => (
            <Card key={f.id}>
              <Text variant="h3">{person(f.requester)} <Text variant="small">@{f.requester?.username}</Text></Text>
              <Row>
                <Button title="Прийняти" small style={{ flex: 1 }} busy={busy === f.id} onPress={() => void run(f.id, () => api(`/api/friends/${f.id}`, { method: "PATCH", body: { action: "accept" } }))} />
                <Button title="Відхилити" small variant="secondary" style={{ flex: 1 }} disabled={busy === f.id} onPress={() => void run(f.id, () => api(`/api/friends/${f.id}`, { method: "PATCH", body: { action: "decline" } }))} />
              </Row>
            </Card>
          ))}
        </>
      ) : null}

      <Text variant="h2">Друзі</Text>
      {data && data.accepted.length === 0 ? <Text variant="muted">Поки що немає друзів. Надішли перший запит.</Text> : null}
      {(data?.accepted ?? []).map((f) => {
        const other = f.requester_id === myId ? f.addressee : f.requester;
        return (
          <ListItem
            key={f.id}
            title={person(other)}
            subtitle={`@${other?.username ?? ""} · ${fmt(other?.total_xp)} XP`}
            onPress={() => other && router.push(`/profile/${other.username}`)}
            right={
              <Button
                title="✕"
                variant="ghost"
                small
                onPress={() =>
                  Alert.alert(`Видалити @${other?.username ?? ""} з друзів?`, undefined, [
                    { text: "Скасувати", style: "cancel" },
                    { text: "Видалити", style: "destructive", onPress: () => void run(f.id, () => api(`/api/friends/${f.id}`, { method: "DELETE" })) }
                  ])
                }
              />
            }
          />
        );
      })}

      {data && data.outgoing.length > 0 ? (
        <>
          <Text variant="h2">Надіслані запити</Text>
          {data.outgoing.map((f) => (
            <ListItem
              key={f.id}
              title={person(f.addressee)}
              subtitle="Запит надіслано"
              right={<Button title="Скасувати" variant="ghost" small busy={busy === f.id} onPress={() => void run(f.id, () => api(`/api/friends/${f.id}`, { method: "DELETE" }))} />}
            />
          ))}
        </>
      ) : null}
    </Screen>
  );
}
