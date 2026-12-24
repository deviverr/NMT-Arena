import { useEffect } from "react";
import { router } from "expo-router";
import { Button, Card, Empty, Loading, Screen, Text } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { timeAgo } from "@/lib/format";
import { openAppLink } from "@/lib/links";
import { useColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

type Item = { id: string; type: string; title: string; body: string | null; link: string | null; is_read: boolean | null; created_at: string };

export default function NotificationsScreen() {
  const c = useColors();
  const { session } = useAuth();
  const { data, loading, refreshing, refresh } = useLoad(() => api<{ items: Item[]; unread: number }>("/api/notifications"), [session?.user.id]);
  // Opening the list marks everything as read (same as the site's bell).
  useEffect(() => {
    if (data && data.unread > 0) void api("/api/notifications/read", { body: {} }).catch(() => undefined);
  }, [data]);

  if (!session) return <Screen><Empty icon="notifications-outline" title="Увійди, щоб отримувати сповіщення" action={<Button title="Увійти" onPress={() => router.push("/login")} />} /></Screen>;
  if (loading && !data) return <Loading />;
  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      {data && data.items.length === 0 ? <Empty icon="notifications-off-outline" title="Сповіщень поки немає" body="Тут з’являться запити в друзі, дуелі, бейджі та покупки." /> : null}
      {(data?.items ?? []).map((n) => (
        <Card key={n.id} tone={n.is_read ? undefined : "accent"} onPress={n.link ? () => openAppLink(n.link!) : undefined}>
          <Text variant="h3">{n.title}</Text>
          {n.body ? <Text variant="muted">{n.body}</Text> : null}
          <Text variant="small" color={c.subtle}>{timeAgo(n.created_at)}</Text>
        </Card>
      ))}
    </Screen>
  );
}
