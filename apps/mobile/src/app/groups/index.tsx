import { useState } from "react";
import { defaultGroupPrivacy } from "@nmt-arena/shared";
import { router, useLocalSearchParams } from "expo-router";
import { Button, Card, CardTitle, Empty, Input, ListItem, Notice, Screen, Segmented, Select, Text } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { useLoad } from "@/lib/use-load";

const GROUP_TYPES: Record<string, string> = { general: "Команда друзів", school_class: "Шкільний клас", study_group: "Навчальна група" };

type GroupLite = { id: string; name: string; group_type: string | null; member_count: number | null };

async function loadGroups(userId: string | null) {
  const [pub, mine] = await Promise.all([
    supabase.from("groups").select("id, name, group_type, member_count").eq("privacy", "public").order("member_count", { ascending: false }).limit(12),
    userId ? supabase.from("group_members").select("groups(id, name, group_type, member_count)").eq("user_id", userId) : Promise.resolve({ data: [] })
  ]);
  const my = ((mine.data ?? []) as unknown as { groups: GroupLite | null }[]).map((m) => m.groups).filter((g): g is GroupLite => Boolean(g));
  return { mine: my, public: (pub.data ?? []) as GroupLite[] };
}

export default function GroupsScreen() {
  const params = useLocalSearchParams<{ code?: string }>();
  const { session } = useAuth();
  const { data, refreshing, refresh } = useLoad(() => loadGroups(session?.user.id ?? null), [session?.user.id]);
  const [mode, setMode] = useState<"join" | "create">("join");
  const [code, setCode] = useState(params.code ?? "");
  const [name, setName] = useState("");
  const [type, setType] = useState("general");
  const [privacy, setPrivacy] = useState<"public" | "private">("public");
  const [joinMode, setJoinMode] = useState<"invite_code" | "approval">("invite_code");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);

  async function join() {
    setBusy(true);
    setMessage(null);
    try {
      const res = await api<{ id?: string; pending?: boolean }>("/api/groups/join", { body: { invite_code: code.trim() } });
      if (res.pending) setMessage({ text: "Запит на вступ надіслано. Власник групи має його підтвердити.", ok: true });
      else if (res.id) router.push(`/groups/${res.id}`);
    } catch (err) {
      setMessage({ text: errorMessage(err), ok: false });
    } finally {
      setBusy(false);
    }
  }

  async function create() {
    setBusy(true);
    setMessage(null);
    try {
      const res = await api<{ id: string }>("/api/groups", { body: { name: name.trim(), group_type: type, privacy, join_mode: joinMode } });
      router.push(`/groups/${res.id}`);
    } catch (err) {
      setMessage({ text: errorMessage(err), ok: false });
    } finally {
      setBusy(false);
    }
  }

  const row = (g: GroupLite) => (
    <ListItem key={g.id} title={g.name} subtitle={`${GROUP_TYPES[g.group_type ?? "general"]} · ${g.member_count ?? 1} учасник(ів)`} chevron onPress={() => router.push(`/groups/${g.id}`)} />
  );

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Text variant="muted">Класи, школи та навчальні команди з власними рейтингами, приватними запрошеннями та звітом чесної гри для вчителя.</Text>
      {session ? (
        <>
          {data && data.mine.length > 0 ? (
            <>
              <Text variant="h2">Мої групи</Text>
              {data.mine.map(row)}
            </>
          ) : null}
          <Card>
            <Segmented value={mode} onChange={setMode} options={[{ value: "join", label: "Приєднатися" }, { value: "create", label: "Створити" }]} />
            {mode === "join" ? (
              <>
                <Input value={code} onChangeText={setCode} placeholder="Код запрошення" autoCapitalize="characters" autoCorrect={false} maxLength={16} />
                <Text variant="small">Учасники однієї групи бачать школу, заклад вступу й місто одне одного.</Text>
                <Button title="Приєднатися" busy={busy} disabled={code.trim().length < 4} onPress={() => void join()} />
              </>
            ) : (
              <>
                <Input value={name} onChangeText={setName} placeholder="Назва групи" maxLength={60} />
                <Select label="Тип" value={type} onChange={(value) => { setType(value); setPrivacy(defaultGroupPrivacy(value)); }} options={Object.entries(GROUP_TYPES).map(([value, label]) => ({ value, label }))} />
                <Select label="Видимість" value={privacy} onChange={setPrivacy} options={[{ value: "public", label: "Публічна" }, { value: "private", label: "Приватна" }]} />
                <Select label="Вступ" value={joinMode} onChange={setJoinMode} options={[{ value: "invite_code", label: "За кодом одразу" }, { value: "approval", label: "Через підтвердження" }]} />
                <Text variant="small">Учасники однієї групи бачать школу, заклад вступу й місто одне одного.</Text>
                <Button title="Створити" busy={busy} disabled={name.trim().length < 2} onPress={() => void create()} />
              </>
            )}
            {message ? <Notice message={message.text} tone={message.ok ? "accent" : "danger"} /> : null}
          </Card>
        </>
      ) : (
        <Empty icon="school-outline" title="Увійди, щоб створювати групи та приєднуватися до них" action={<Button title="Увійти" onPress={() => router.push("/login")} />} />
      )}
      {data && data.public.length > 0 ? (
        <>
          <CardTitle icon="globe-outline">Публічні групи</CardTitle>
          {data.public.map(row)}
        </>
      ) : null}
    </Screen>
  );
}
