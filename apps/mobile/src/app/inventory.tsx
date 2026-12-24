import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { Button, Card, CardTitle, Empty, Loading, Notice, Row, Screen, Segmented, Text } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { RARITY_COLOR, TYPE_LABELS, TYPE_TO_SLOT, swatch, type Cosmetic, type Loadout } from "@/lib/cosmetics";
import { fmt, formatDate } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import { useColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

async function load(userId: string) {
  const [events, cosmetics, badges, purchases, loadout] = await Promise.all([
    supabase.from("inventory_events").select("id, event_type, title_ua, amount_coins, created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(100),
    supabase.from("user_cosmetics").select("acquired_at, cosmetics(*)").eq("user_id", userId).order("acquired_at", { ascending: false }),
    supabase.from("user_badges").select("earned_at, badge_definitions(name_ua, emoji)").eq("user_id", userId).order("earned_at", { ascending: false }),
    supabase.from("purchases").select("id, kind, price_uah, coin_amount, status, created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(30),
    supabase.from("profile_loadout").select("*").eq("user_id", userId).maybeSingle()
  ]);
  return {
    events: events.data ?? [],
    items: ((cosmetics.data ?? []) as unknown as { cosmetics: Cosmetic | null }[]).map((r) => r.cosmetics).filter((c): c is Cosmetic => Boolean(c)),
    badges: (badges.data ?? []) as unknown as { earned_at: string | null; badge_definitions: { name_ua: string; emoji: string } | null }[],
    purchases: purchases.data ?? [],
    loadout: (loadout.data ?? null) as Loadout | null
  };
}

export default function InventoryScreen() {
  const c = useColors();
  const { session, me } = useAuth();
  const { data, loading, refreshing, refresh, setData } = useLoad(() => load(session!.user.id), [session?.user.id]);
  const [tab, setTab] = useState<"items" | "history">("items");
  const [busy, setBusy] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  if (!session) return <Screen><Empty title="Увійди, щоб бачити інвентар" action={<Button title="Увійти" onPress={() => router.push("/login")} />} /></Screen>;
  if (loading && !data) return <Loading />;

  async function equip(item: Cosmetic, on: boolean) {
    const slot = TYPE_TO_SLOT[item.type];
    if (!slot) return;
    setBusy(item.id);
    setProblem(null);
    try {
      await api("/api/shop/equip", { body: { [slot]: on ? item.id : null } });
      setData((d) => (d ? { ...d, loadout: { ...(d.loadout ?? ({} as Loadout)), [slot]: on ? item.id : null } } : d));
    } catch (err) {
      setProblem(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Card tone="coin">
        <Text variant="label" color={c.coin}>Баланс</Text>
        <Text variant="number" color={c.coin}>₴ {fmt(me?.coin_balance)}</Text>
        <Text variant="small">Заморозок стріку: {me?.streak_freezes ?? 0}</Text>
      </Card>
      <Segmented value={tab} onChange={setTab} options={[{ value: "items", label: "Колекція" }, { value: "history", label: "Історія" }]} />
      {problem ? <Notice message={problem} tone="danger" /> : null}
      {tab === "items" ? (
        <>
          {data?.items.length === 0 ? <Empty title="Колекція поки порожня" body="Загляни в магазин — рамки, кольори ніку та теми HUD чекають." action={<Button title="До магазину" onPress={() => router.push("/shop")} />} /> : null}
          {(data?.items ?? []).map((item) => {
            const slot = TYPE_TO_SLOT[item.type];
            const on = Boolean(slot && data?.loadout?.[slot] === item.id);
            return (
              <Card key={item.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, borderColor: RARITY_COLOR[item.rarity ?? "common"], borderWidth: 2 }}>
                <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: swatch(item.css_value) ?? c.inset, alignItems: "center", justifyContent: "center" }}>
                  {item.type === "flair" ? <Text style={{ fontSize: 22 }}>{item.css_value}</Text> : null}
                </View>
                <View style={{ flex: 1 }}>
                  <Text variant="h3">{item.name_ua}</Text>
                  <Text variant="small">{TYPE_LABELS[item.type] ?? item.type}</Text>
                </View>
                {slot ? <Button small title={on ? "Зняти" : "Одягнути"} variant={on ? "secondary" : "primary"} busy={busy === item.id} onPress={() => void equip(item, !on)} /> : null}
              </Card>
            );
          })}
          {data && data.badges.length > 0 ? (
            <Card>
              <CardTitle icon="ribbon">Бейджі</CardTitle>
              <Row style={{ flexWrap: "wrap" }}>
                {data.badges.map((b, i) => <Text key={i}>{b.badge_definitions?.emoji} {b.badge_definitions?.name_ua}   </Text>)}
              </Row>
            </Card>
          ) : null}
        </>
      ) : (
        <>
          {(data?.events ?? []).map((e) => (
            <Card key={e.id} style={{ flexDirection: "row", alignItems: "center", padding: 12 }}>
              <View style={{ flex: 1 }}>
                <Text variant="h3">{e.title_ua}</Text>
                <Text variant="small">{formatDate(e.created_at, true)}</Text>
              </View>
              {e.amount_coins ? <Text style={{ fontWeight: "900" }} color={c.coin}>+₴ {fmt(e.amount_coins)}</Text> : null}
            </Card>
          ))}
          {data && data.purchases.length > 0 ? (
            <Card>
              <CardTitle icon="receipt-outline">Покупки</CardTitle>
              {data.purchases.map((p) => (
                <Row key={p.id} style={{ justifyContent: "space-between" }}>
                  <Text>{p.kind === "backpack" ? `🎒 ₴ ${fmt(p.coin_amount)}` : "✨ Косметика"} · {formatDate(p.created_at)}</Text>
                  <Text variant="small" color={p.status === "paid" ? c.accent : c.subtle}>{p.status === "paid" ? "оплачено" : p.status === "refunded" ? "повернено" : p.status === "failed" ? "не вдалося" : "очікує"}</Text>
                </Row>
              ))}
            </Card>
          ) : null}
          {data && data.events.length === 0 ? <Empty title="Історія порожня" /> : null}
        </>
      )}
    </Screen>
  );
}
