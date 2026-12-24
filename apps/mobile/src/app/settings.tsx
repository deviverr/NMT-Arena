import { useEffect, useState } from "react";
import { Alert, Linking, Switch, View } from "react-native";
import { router } from "expo-router";
import * as Application from "expo-application";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { Button, Card, CardTitle, Input, Loading, Notice, Row, Screen, Text } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { openSitePage } from "@/lib/links";
import { purchasesAvailable, restorePurchases } from "@/lib/purchases";
import { supabase } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

type Prefs = { email_notifications: boolean; show_socials: boolean };

export default function SettingsScreen() {
  const c = useColors();
  const { me, session, signOut } = useAuth();
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);

  useEffect(() => {
    void supabase.rpc("get_my_profile").maybeSingle().then(({ data }) => {
      if (data) setPrefs({ email_notifications: Boolean(data.email_notifications), show_socials: Boolean(data.show_socials) });
    });
  }, []);

  async function toggle(field: keyof Prefs, next: boolean) {
    setPrefs((p) => (p ? { ...p, [field]: next } : p));
    try {
      await api("/api/profile", { method: "PATCH", body: { [field]: next } });
      setMessage({ text: "Збережено", ok: true });
    } catch (err) {
      setPrefs((p) => (p ? { ...p, [field]: !next } : p));
      setMessage({ text: errorMessage(err), ok: false });
    }
  }

  async function exportData() {
    setBusy("export");
    setMessage(null);
    try {
      const data = await api("/api/profile/export");
      const file = new File(Paths.cache, `nmt-arena-${me?.username ?? "data"}.json`);
      if (file.exists) file.delete();
      file.create();
      file.write(JSON.stringify(data, null, 2));
      await Sharing.shareAsync(file.uri, { mimeType: "application/json", dialogTitle: "Мої дані НМТ Арени" });
    } catch (err) {
      setMessage({ text: errorMessage(err, "Не вдалося експортувати дані"), ok: false });
    } finally {
      setBusy(null);
    }
  }

  function deleteAccount() {
    Alert.alert("Видалити акаунт назавжди?", "Профіль, результати, бейджі, гривеньки та покупки буде видалено. Це не можна скасувати.", [
      { text: "Скасувати", style: "cancel" },
      {
        text: "Видалити",
        style: "destructive",
        onPress: async () => {
          setBusy("delete");
          try {
            await api("/api/profile", { method: "DELETE", body: { confirm } });
            await signOut();
            router.replace("/");
          } catch (err) {
            setMessage({ text: errorMessage(err, "Не вдалося видалити акаунт"), ok: false });
            setBusy(null);
          }
        }
      }
    ]);
  }

  if (!prefs || !me) return <Loading />;
  const confirmed = confirm.trim().toLowerCase() === me.username.toLowerCase();
  return (
    <Screen>
      <Card>
        <CardTitle icon="notifications">Сповіщення</CardTitle>
        <Row style={{ justifyContent: "space-between" }}>
          <Text style={{ flex: 1 }}>Email-сповіщення (стріки, групи)</Text>
          <Switch value={prefs.email_notifications} onValueChange={(v) => void toggle("email_notifications", v)} trackColor={{ true: c.brand }} />
        </Row>
        <Row style={{ justifyContent: "space-between" }}>
          <Text style={{ flex: 1 }}>Push-сповіщення на телефоні</Text>
          <Button title="Налаштувати" variant="ghost" small onPress={() => void Linking.openSettings()} />
        </Row>
      </Card>
      <Card>
        <CardTitle icon="shield-checkmark">Приватність</CardTitle>
        <Row style={{ justifyContent: "space-between" }}>
          <Text style={{ flex: 1 }}>Показувати соцмережі в профілі</Text>
          <Switch value={prefs.show_socials} onValueChange={(v) => void toggle("show_socials", v)} trackColor={{ true: c.brand }} />
        </Row>
        <Button title="Завантажити мої дані (JSON)" icon="download-outline" variant="secondary" busy={busy === "export"} onPress={() => void exportData()} />
        <Row style={{ flexWrap: "wrap" }}>
          <Button title="Конфіденційність" variant="ghost" small onPress={() => openSitePage("/privacy-policy", "Конфіденційність")} />
          <Button title="Умови" variant="ghost" small onPress={() => openSitePage("/terms", "Умови")} />
        </Row>
      </Card>
      {session && purchasesAvailable() ? (
        <Card>
          <CardTitle icon="card">Покупки</CardTitle>
          <Button
            title="Відновити покупки"
            variant="secondary"
            busy={busy === "restore"}
            onPress={() => {
              setBusy("restore");
              void restorePurchases(session.user.id).then((ok) => {
                setBusy(null);
                setMessage({ text: ok ? "Покупки синхронізовано" : "Не вдалося відновити покупки", ok });
              });
            }}
          />
        </Card>
      ) : null}
      {message ? <Notice message={message.text} tone={message.ok ? "accent" : "danger"} /> : null}
      <Card tone="danger">
        <CardTitle icon="trash" color={c.danger}>Видалити акаунт</CardTitle>
        <Text variant="muted">Введи свій нікнейм @{me.username}, щоб підтвердити.</Text>
        <Input value={confirm} onChangeText={setConfirm} placeholder={me.username} autoCapitalize="none" autoCorrect={false} />
        <Button title="Видалити акаунт" variant="danger" disabled={!confirmed} busy={busy === "delete"} onPress={deleteAccount} />
      </Card>
      <View style={{ alignItems: "center" }}>
        <Text variant="small">НМТ Арена {Application.nativeApplicationVersion ?? ""} ({Application.nativeBuildVersion ?? ""})</Text>
      </View>
    </Screen>
  );
}
