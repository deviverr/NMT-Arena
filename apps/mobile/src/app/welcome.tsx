import { useMemo, useState } from "react";
import { router } from "expo-router";
import { PARENTAL_CONSENT_AGE, TERMS_VERSION, isAutoUsername, mayBeUnderConsentAge } from "@nmt-arena/shared";
import { Button, Card, Checkbox, Input, Notice, Row, Screen, Select, Text } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { openSitePage } from "@/lib/links";
import { useColors } from "@/lib/theme";

/** Terms + age / parental consent (same rules as the site's /welcome and /api/profile/consent). */
export default function WelcomeScreen() {
  const c = useColors();
  const { me, refreshMe, signOut } = useAuth();
  const maxYear = Math.min(2025, new Date().getFullYear() - 8);
  const years = useMemo(() => Array.from({ length: maxYear - 1950 + 1 }, (_, i) => String(maxYear - i)), [maxYear]);
  const [birthYear, setBirthYear] = useState("");
  const chooseUsername = isAutoUsername(me?.username);
  const [username, setUsername] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [parental, setParental] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const year = Number(birthYear);
  const validYear = Number.isInteger(year) && year >= 1950 && year <= maxYear;
  const needsParent = validYear && mayBeUnderConsentAge(year);
  const validUsername = !chooseUsername || /^[A-Za-z0-9_]{3,32}$/.test(username);
  const canSubmit = validYear && validUsername && accepted && (!needsParent || parental) && !busy;

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await api("/api/profile/consent", { body: { terms_version: TERMS_VERSION, birth_year: year, parental_consent: needsParent ? parental : false, ...(chooseUsername ? { username } : {}) } });
      await refreshMe();
      router.replace("/");
    } catch (err) {
      setError(errorMessage(err, "Не вдалося зберегти згоду"));
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Text style={{ fontSize: 44 }}>👋</Text>
      <Text variant="title">Ласкаво просимо{me ? `, ${me.display_name ?? me.username}` : ""}!</Text>
      <Text variant="muted">Лишився один крок. Прийми правила й вкажи рік народження.</Text>
      <Card>
        <Text>✅ Застосунок читає лише сторінки тестів на zno.osvita.ua.</Text>
        <Text>✅ Ми не продаємо дані.</Text>
        <Text>✅ Акаунт і всі дані можна експортувати або видалити в налаштуваннях.</Text>
        <Text>✏️ Школу, місто й область можна додати пізніше у своєму профілі. Їх бачать лише учасники твоїх груп.</Text>
      </Card>
      {chooseUsername ? (
        <Input
          label="Нік на Арені"
          value={username}
          onChangeText={(value) => setUsername(value.trim())}
          maxLength={32}
          autoCapitalize="none"
          autoCorrect={false}
          hint="Його бачать усі в рейтингу. Латинські літери, цифри та _, від 3 символів. Не пиши справжнє прізвище."
        />
      ) : null}
      <Select
        label="Рік народження"
        value={birthYear}
        onChange={setBirthYear}
        placeholder="— обери рік —"
        options={years.map((y) => ({ value: y, label: y }))}
      />
      <Text variant="small">Потрібен лише щоб перевірити, чи потрібна згода батьків. Не показується в профілі.</Text>
      <Checkbox checked={accepted} onChange={setAccepted}>Я прочитав(-ла) і приймаю Умови використання та Політику конфіденційності, зокрема правила чесної гри.</Checkbox>
      <Row style={{ flexWrap: "wrap" }}>
        <Button title="Умови" variant="ghost" small onPress={() => openSitePage("/terms", "Умови")} />
        <Button title="Конфіденційність" variant="ghost" small onPress={() => openSitePage("/privacy-policy", "Конфіденційність")} />
        <Button title="Чесна гра" variant="ghost" small onPress={() => openSitePage("/fair-play", "Чесна гра")} />
      </Row>
      {needsParent ? (
        <Card tone="coin" style={{ gap: 10 }}>
          <Text color={c.coin} style={{ fontWeight: "700" }}>
            Тобі ще немає {PARENTAL_CONSENT_AGE} років, тому потрібна згода одного з батьків або опікуна. Покажи їм Умови та Політику конфіденційності.
          </Text>
          <Checkbox checked={parental} onChange={setParental}>Мої батьки/опікуни погодились, щоб я користувався(-лась) NMT Arena</Checkbox>
        </Card>
      ) : null}
      {error ? <Notice message={error} tone="danger" /> : null}
      <Button title={busy ? "Зберігаємо..." : "Продовжити"} disabled={!canSubmit} busy={busy} onPress={() => void submit()} />
      <Button title="Вийти" variant="ghost" small onPress={() => void signOut().then(() => router.replace("/"))} />
    </Screen>
  );
}
