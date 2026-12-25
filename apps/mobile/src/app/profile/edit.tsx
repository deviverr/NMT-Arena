import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { ukrainianRegions } from "@nmt-arena/shared";
import { Avatar, Button, Card, Input, Loading, Notice, Row, Screen, Select, Text } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { goBack } from "@/lib/links";
import { supabase } from "@/lib/supabase";

type Fields = {
  display_name: string;
  bio: string;
  school: string;
  college: string;
  city: string;
  region: string;
  discord_username: string;
  instagram_handle: string;
  telegram_handle: string;
};

const FIELDS: { key: Exclude<keyof Fields, "bio" | "region">; label: string; max: number }[] = [
  { key: "display_name", label: "Ім'я для показу", max: 60 },
  { key: "school", label: "Школа", max: 120 },
  { key: "college", label: "Коледж/виш", max: 120 },
  { key: "city", label: "Місто", max: 120 },
  { key: "discord_username", label: "Discord", max: 64 },
  { key: "instagram_handle", label: "Instagram", max: 64 },
  { key: "telegram_handle", label: "Telegram", max: 64 }
];

export default function EditProfileScreen() {
  const { me, refreshMe } = useAuth();
  const [values, setValues] = useState<Fields | null>(null);
  const [avatar, setAvatar] = useState<string | null>(null);
  const [busy, setBusy] = useState<"save" | "avatar" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void supabase.rpc("get_my_profile").maybeSingle().then(({ data }) => {
      if (!data) return;
      setAvatar(data.avatar_url);
      setValues({
        display_name: data.display_name ?? "",
        bio: data.bio ?? "",
        school: data.school ?? "",
        college: data.college ?? "",
        city: data.city ?? "",
        region: data.region ?? "",
        discord_username: data.discord_username ?? "",
        instagram_handle: data.instagram_handle ?? "",
        telegram_handle: data.telegram_handle ?? ""
      });
    });
  }, []);

  async function pickAvatar() {
    setError(null);
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 1 });
    if (result.canceled || !result.assets[0]) return;
    setBusy("avatar");
    try {
      // Same as the site: a centred 256px JPEG data URL (server caps ~200 KB).
      const context = ImageManipulator.manipulate(result.assets[0].uri);
      context.resize({ width: 256, height: 256 });
      const image = await context.renderAsync();
      const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.82, base64: true });
      const data = await api<{ avatar_url: string }>("/api/profile/avatar", { body: { data_url: `data:image/jpeg;base64,${saved.base64}` } });
      setAvatar(data.avatar_url);
      await refreshMe();
    } catch (err) {
      setError(errorMessage(err, "Помилка завантаження"));
    } finally {
      setBusy(null);
    }
  }

  async function save() {
    if (!values) return;
    setBusy("save");
    setError(null);
    try {
      const payload = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v.trim() === "" ? null : v.trim()]));
      await api("/api/profile", { method: "PATCH", body: payload });
      await refreshMe();
      goBack("/more");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  if (!values) return <Loading />;
  const set = (key: keyof Fields) => (v: string) => setValues((prev) => (prev ? { ...prev, [key]: v } : prev));
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen>
        <Card>
          <Row gap={14}>
            <Avatar name={me?.username ?? "?"} uri={avatar} size={72} />
            <Button title="Змінити аватар" variant="secondary" small busy={busy === "avatar"} onPress={() => void pickAvatar()} />
          </Row>
        </Card>
        <Input label="Про себе" value={values.bio} onChangeText={set("bio")} multiline maxLength={240} />
        <Select label="Регіон" value={values.region} onChange={set("region")} placeholder="— не вказано —" options={ukrainianRegions.map((r) => ({ value: r, label: r }))} />
        <Text variant="muted">Область, школу, заклад вступу й місто бачать лише учасники твоїх груп.</Text>
        {FIELDS.map((f) => <Input key={f.key} label={f.label} value={values[f.key]} onChangeText={set(f.key)} maxLength={f.max} autoCapitalize={f.key.includes("_") ? "none" : "sentences"} />)}
        {error ? <Notice message={error} tone="danger" /> : null}
        <Button title="Зберегти" busy={busy === "save"} onPress={() => void save()} />
      </Screen>
    </KeyboardAvoidingView>
  );
}
