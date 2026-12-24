import { useMemo, useState } from "react";
import { Alert, ScrollView, View } from "react-native";
import { router } from "expo-router";
import type { PurchasesStoreProduct } from "react-native-purchases";
import { storeProductId } from "@nmt-arena/shared";
import { TabHeader } from "@/components/tab-header";
import { Button, Card, CardTitle, Chip, ErrorBox, Input, Loading, Notice, Row, Screen, Text } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { RARITY_COLOR, RARITY_LABEL, TYPE_LABELS, TYPE_ORDER, TYPE_TO_SLOT, swatch, type CoinPack, type Cosmetic, type Loadout } from "@/lib/cosmetics";
import { fmt } from "@/lib/format";
import { buyStoreProduct, loadStoreProducts, purchasesAvailable, restorePurchases } from "@/lib/purchases";
import { supabase } from "@/lib/supabase";
import { useColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

const PACKS = "packs";

async function loadShop(userId: string | null) {
  const [cosmetics, packs] = await Promise.all([
    supabase.from("cosmetics").select("*").eq("is_active", true).order("type"),
    supabase.from("coin_packs").select("*").eq("is_active", true).order("price_uah")
  ]);
  if (cosmetics.error) throw cosmetics.error;
  let owned: number[] = [];
  let loadout: Loadout | null = null;
  if (userId) {
    const [ownedRows, loadoutRow] = await Promise.all([
      supabase.from("user_cosmetics").select("cosmetic_id").eq("user_id", userId),
      supabase.from("profile_loadout").select("*").eq("user_id", userId).maybeSingle()
    ]);
    owned = (ownedRows.data ?? []).map((r) => r.cosmetic_id);
    loadout = loadoutRow.data ?? null;
  }
  const items = (cosmetics.data ?? []) as Cosmetic[];
  const packList = (packs.data ?? []) as CoinPack[];
  // Store prices (localised by Apple / Google) for real-money items.
  const ids = [
    ...packList.map((p) => storeProductId("backpack", p.slug)),
    ...items.filter((i) => i.money_price_uah != null).map((i) => storeProductId("cosmetic", i.slug))
  ];
  const products = await loadStoreProducts(ids);
  return { items, packs: packList, owned, loadout, products };
}

export default function ShopScreen() {
  const c = useColors();
  const { session, me, refreshMe } = useAuth();
  const userId = session?.user.id ?? null;
  const { data, error, loading, refreshing, refresh, setData } = useLoad(() => loadShop(userId), [userId]);
  const [tab, setTab] = useState<string>(TYPE_ORDER[0]!);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const tabs = useMemo(() => {
    const types = new Set((data?.items ?? []).map((i) => i.type));
    return [...TYPE_ORDER.filter((t) => types.has(t)), ...(data?.packs.length ? [PACKS] : [])];
  }, [data]);
  const activeTab = tabs.includes(tab) ? tab : tabs[0] ?? PACKS;
  const ownedSet = new Set(data?.owned ?? []);
  const balance = me?.coin_balance ?? 0;

  function requireLogin() {
    if (session) return false;
    router.push("/login");
    return true;
  }

  async function run(key: string, action: () => Promise<string | null>) {
    setBusy(key);
    setNotice(null);
    setProblem(null);
    try {
      const message = await action();
      if (message) setNotice(message);
    } catch (err) {
      setProblem(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  const buyWithCoins = (item: Cosmetic) => {
    if (requireLogin()) return;
    Alert.alert(item.name_ua, `Купити за ₴ ${fmt(item.coin_price)}?`, [
      { text: "Скасувати", style: "cancel" },
      {
        text: "Купити",
        onPress: () =>
          void run(`c${item.id}`, async () => {
            await api("/api/shop/buy", { body: { cosmetic_id: item.id } });
            setData((d) => (d ? { ...d, owned: [...d.owned, item.id] } : d));
            await refreshMe();
            return `«${item.name_ua}» у колекції!`;
          })
      }
    ]);
  };

  const equip = (item: Cosmetic, on: boolean) => {
    const slot = TYPE_TO_SLOT[item.type];
    if (!slot) return;
    void run(`c${item.id}`, async () => {
      await api("/api/shop/equip", { body: { [slot]: on ? item.id : null } });
      setData((d) => (d ? { ...d, loadout: { ...(d.loadout ?? ({} as Loadout)), [slot]: on ? item.id : null } } : d));
      return on ? "Одягнуто" : "Знято";
    });
  };

  // Real-money items go through Apple / Google; the server grants them from the store webhook.
  const buyWithStore = (product: PurchasesStoreProduct | undefined, key: string, what: string) => {
    if (requireLogin() || !userId) return;
    if (!product) {
      setProblem("Покупка в застосунку поки недоступна. Спробуй пізніше.");
      return;
    }
    void run(key, async () => {
      const before = me?.coin_balance ?? 0;
      const outcome = await buyStoreProduct(product, userId);
      if (!outcome.ok) {
        if (outcome.cancelled) return null;
        throw new Error(outcome.message);
      }
      // The webhook usually lands within seconds; poll the profile briefly.
      for (let i = 0; i < 6; i += 1) {
        await new Promise((r) => setTimeout(r, 1500));
        const next = await refreshMe();
        if (next && next.coin_balance !== before) break;
      }
      void refresh();
      return `Оплату прийнято: ${what}. Зарахування може зайняти до хвилини.`;
    });
  };

  if (loading && !data) return <View style={{ flex: 1 }}><TabHeader title="Магазин" /><Loading /></View>;

  const items = (data?.items ?? []).filter((i) => i.type === activeTab);
  return (
    <View style={{ flex: 1 }}>
      <TabHeader title="Магазин" subtitle="Косметика не впливає на XP чи рейтинг" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8, paddingBottom: 8 }}>
        {tabs.map((t) => <Chip key={t} label={t === PACKS ? "🎒 Рюкзаки" : TYPE_LABELS[t] ?? t} active={activeTab === t} onPress={() => setTab(t)} />)}
      </ScrollView>
      <Screen refreshing={refreshing} onRefresh={refresh}>
        {error ? <ErrorBox message={error} onRetry={refresh} /> : null}
        {session ? (
          <Card tone="coin" style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <View>
              <Text variant="label" color={c.coin}>Баланс</Text>
              <Text variant="number" color={c.coin}>₴ {fmt(balance)}</Text>
            </View>
            <Button title="Інвентар" icon="briefcase-outline" variant="secondary" small onPress={() => router.push("/inventory")} />
          </Card>
        ) : (
          <Button title="Увійти, щоб купувати" icon="log-in-outline" onPress={() => router.push("/login")} />
        )}
        {notice ? <Notice message={notice} /> : null}
        {problem ? <Notice message={problem} tone="danger" /> : null}

        {activeTab === PACKS ? (
          <>
            <Card tone="coin">
              <Text style={{ fontWeight: "800" }} color={c.coin}>🛡️ Фіксований вміст — жодних випадкових скриньок. Оплата через {process.env.EXPO_OS === "ios" ? "App Store" : "Google Play"}.</Text>
            </Card>
            {(data?.packs ?? []).map((pack) => {
              const product = data?.products.get(storeProductId("backpack", pack.slug));
              return (
                <Card key={pack.id} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <Text style={{ fontSize: 40 }}>🎒</Text>
                  <View style={{ flex: 1 }}>
                    <Text variant="h3">{pack.name_ua}</Text>
                    <Text variant="small">{pack.description_ua}</Text>
                    <Text style={{ fontWeight: "900" }} color={c.coin}>₴ {fmt(pack.coin_amount)}</Text>
                  </View>
                  <Button
                    small
                    title={product ? product.priceString : purchasesAvailable() ? "Недоступно" : "Скоро"}
                    disabled={!product}
                    busy={busy === `p${pack.id}`}
                    onPress={() => buyWithStore(product, `p${pack.id}`, `${pack.name_ua} (₴ ${fmt(pack.coin_amount)})`)}
                  />
                </Card>
              );
            })}
            {session && purchasesAvailable() ? (
              <Button
                title="Відновити покупки"
                variant="ghost"
                small
                onPress={() => void run("restore", async () => ((await restorePurchases(session.user.id)) ? "Покупки синхронізовано" : "Не вдалося відновити покупки"))}
              />
            ) : null}
          </>
        ) : (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {items.map((item) => {
              const owned = ownedSet.has(item.id);
              const slot = TYPE_TO_SLOT[item.type];
              const equipped = Boolean(slot && data?.loadout?.[slot] === item.id);
              const color = swatch(item.css_value);
              const product = item.money_price_uah != null ? data?.products.get(storeProductId("cosmetic", item.slug)) : undefined;
              const key = `c${item.id}`;
              return (
                <Card key={item.id} style={{ width: "48%", borderColor: RARITY_COLOR[item.rarity ?? "common"] ?? c.line, borderWidth: 2 }}>
                  <View style={{ height: 64, borderRadius: 14, backgroundColor: c.inset, alignItems: "center", justifyContent: "center" }}>
                    {item.type === "flair" ? (
                      <Text style={{ fontSize: 32 }}>{item.css_value ?? "✨"}</Text>
                    ) : item.type === "name_color" ? (
                      <Text variant="h2" color={color ?? c.fg}>{me?.username ?? "Нік"}</Text>
                    ) : (
                      <View style={{ width: 44, height: 44, borderRadius: item.type === "avatar_frame" ? 22 : 10, backgroundColor: color ?? c.brand, borderWidth: item.type === "avatar_frame" ? 5 : 0, borderColor: c.card }} />
                    )}
                  </View>
                  <Text variant="h3" numberOfLines={1}>{item.name_ua}</Text>
                  <Text variant="small" color={RARITY_COLOR[item.rarity ?? "common"]}>{RARITY_LABEL[item.rarity ?? "common"] ?? item.rarity}</Text>
                  {owned ? (
                    slot ? (
                      <Button small title={equipped ? "Зняти" : "Одягнути"} variant={equipped ? "secondary" : "primary"} busy={busy === key} onPress={() => equip(item, !equipped)} />
                    ) : (
                      <Chip label="✓ У колекції" />
                    )
                  ) : item.coin_price != null ? (
                    <Button small title={`₴ ${fmt(item.coin_price)}`} disabled={Boolean(session) && balance < item.coin_price} busy={busy === key} onPress={() => buyWithCoins(item)} />
                  ) : item.money_price_uah != null ? (
                    <Button small title={product ? product.priceString : "Скоро"} disabled={!product} busy={busy === key} onPress={() => buyWithStore(product, key, item.name_ua)} />
                  ) : (
                    <Text variant="small">Недоступно</Text>
                  )}
                </Card>
              );
            })}
          </View>
        )}
        {session ? <PromoCode onRedeemed={() => { void refreshMe(); void refresh(); }} /> : null}
      </Screen>
    </View>
  );
}

function PromoCode({ onRedeemed }: { onRedeemed: () => void }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  async function redeem() {
    setBusy(true);
    setMessage(null);
    try {
      const data = await api<{ message?: string }>("/api/shop/promocode/redeem", { body: { code } });
      setMessage({ text: data.message ?? "Промокод активовано!", ok: true });
      setCode("");
      onRedeemed();
    } catch (err) {
      setMessage({ text: errorMessage(err), ok: false });
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card>
      <CardTitle icon="gift">Промокод</CardTitle>
      <Row>
        <View style={{ flex: 1 }}>
          <Input value={code} onChangeText={setCode} placeholder="КОД" autoCapitalize="characters" autoCorrect={false} maxLength={32} />
        </View>
        <Button title="OK" busy={busy} disabled={code.trim().length < 3} onPress={() => void redeem()} />
      </Row>
      {message ? <Notice message={message.text} tone={message.ok ? "accent" : "danger"} /> : null}
    </Card>
  );
}
