import { useState } from "react";
import { View } from "react-native";
import { badges as badgeList } from "@nmt-arena/shared";
import { Button, Card, Loading, Notice, ProgressBar, Row, Screen, Text } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { useColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

type DashBadge = { slug: string; name_ua?: string; nameUa?: string; description_ua?: string; descriptionUa?: string; emoji: string; is_rare?: boolean; earned_at: string | null; progress?: { current: number; goal: number; percent: number } };

export default function BadgesScreen() {
  const c = useColors();
  const { session, refreshMe } = useAuth();
  const { data, loading, refreshing, refresh, reload } = useLoad(
    async () => (session ? (await api<{ badges: DashBadge[] }>("/api/extension/dashboard")).badges : null),
    [session?.user.id]
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  if (loading && session && !data) return <Loading />;
  const bySlug = new Map((data ?? []).map((b) => [b.slug, b]));
  const earnedCount = (data ?? []).filter((b) => b.earned_at).length;

  async function claimF2P() {
    setBusy(true);
    setMessage(null);
    try {
      await api("/api/shop/badge/buy", { body: { badge_slug: "f2p" } });
      setMessage({ text: "Бейдж додано", ok: true });
      void refreshMe();
      reload();
    } catch (err) {
      setMessage({ text: errorMessage(err), ok: false });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      {session ? <Text variant="muted">Зібрано {earnedCount} з {badgeList.length}. Бейджі видаються автоматично після тестів.</Text> : <Text variant="muted">Увійди, щоб бачити свій прогрес.</Text>}
      {message ? <Notice message={message.text} tone={message.ok ? "accent" : "danger"} /> : null}
      {badgeList.map((b) => {
        const mine = bySlug.get(b.slug);
        const earned = Boolean(mine?.earned_at);
        return (
          <Card key={b.slug} tone={earned ? "accent" : undefined}>
            <Row gap={12}>
              <Text style={{ fontSize: 34, opacity: earned ? 1 : 0.45 }}>{b.emoji}</Text>
              <View style={{ flex: 1, gap: 3 }}>
                <Text variant="h3">{b.nameUa}</Text>
                <Text variant="muted">{b.descriptionUa}</Text>
                {earned ? <Text variant="small" color={c.accent}>Отримано {formatDate(mine!.earned_at)}</Text> : null}
                {!earned && mine?.progress ? (
                  <>
                    <ProgressBar percent={mine.progress.percent} height={6} />
                    <Text variant="small">{mine.progress.current}/{mine.progress.goal}</Text>
                  </>
                ) : null}
                {b.slug === "f2p" && session && !earned ? <Button title="Забрати бейдж" small busy={busy} onPress={() => void claimF2P()} /> : null}
              </View>
            </Row>
          </Card>
        );
      })}
    </Screen>
  );
}
