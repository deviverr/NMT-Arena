import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import { useAuth } from "@/lib/auth";
import { fmt } from "@/lib/format";
import { useColors } from "@/lib/theme";
import { Icon, Text } from "./ui";

/** Header for tab root screens: large title + гривеньки balance + notifications bell. */
export function TabHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  const insets = useSafeAreaInsets();
  const c = useColors();
  const { me } = useAuth();
  return (
    <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 16, paddingBottom: 8, backgroundColor: c.bg, gap: 2 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text variant="title" style={{ flex: 1 }} numberOfLines={1}>{title}</Text>
        {right}
        {me ? (
          <>
            <Pressable accessibilityLabel="Баланс гривеньок" onPress={() => router.push("/inventory")} style={{ flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: c.coinSoft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 }}>
              <Text style={{ fontWeight: "900" }} color={c.coin}>₴ {fmt(me.coin_balance)}</Text>
            </Pressable>
            <Pressable accessibilityLabel="Сповіщення" hitSlop={8} onPress={() => router.push("/notifications")} style={{ padding: 6 }}>
              <Icon name="notifications-outline" size={24} color={c.fg} />
            </Pressable>
          </>
        ) : null}
      </View>
      {subtitle ? <Text variant="muted">{subtitle}</Text> : null}
    </View>
  );
}
