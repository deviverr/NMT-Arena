import { View } from "react-native";
import { Card, Chip, Empty, Loading, ProgressBar, Row, Screen, Text } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { daysLeft, fmt, formatDate, percentElapsed } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import { useColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

async function load(userId: string | null) {
  const { data: seasons } = await supabase.from("seasons").select("*").eq("is_active", true).order("kind", { ascending: false });
  const ids = (seasons ?? []).map((s) => s.id);
  const [tiers, progress] = await Promise.all([
    ids.length ? supabase.from("season_tiers").select("*").in("season_id", ids).eq("track", "free").order("xp_required") : Promise.resolve({ data: [] }),
    userId && ids.length ? supabase.from("user_season_progress").select("season_id, xp_in_season").eq("user_id", userId).in("season_id", ids) : Promise.resolve({ data: [] })
  ]);
  return { seasons: seasons ?? [], tiers: tiers.data ?? [], progress: (progress.data ?? []) as { season_id: string; xp_in_season: number | null }[] };
}

export default function SeasonsScreen() {
  const c = useColors();
  const { session } = useAuth();
  const { data, loading, refreshing, refresh } = useLoad(() => load(session?.user.id ?? null), [session?.user.id]);
  if (loading && !data) return <Loading />;
  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <Text variant="muted">Таймер НМТ-циклу та безкоштовні місячні події. Жодного платного пропуску: тільки прогрес від реальних тестів.</Text>
      {data && data.seasons.length === 0 ? <Empty icon="sparkles-outline" title="Активних сезонів поки немає" body="Скоро повернемось 👀" /> : null}
      {(data?.seasons ?? []).map((season) => {
        const cycle = season.kind === "macro";
        const xp = Number(data?.progress.find((p) => p.season_id === season.id)?.xp_in_season ?? 0);
        const tiers = (data?.tiers ?? []).filter((t) => t.season_id === season.id);
        const maxXp = tiers.reduce((m, t) => Math.max(m, t.xp_required), 1);
        return (
          <Card key={season.id}>
            <Row style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
              <View style={{ flex: 1, gap: 4 }}>
                <Chip label={cycle ? "📅 НМТ цикл" : "✨ Місячна подія"} />
                <Text variant="h2">{season.name_ua}</Text>
              </View>
              <View style={{ alignItems: "center" }}>
                <Text variant="number" color={c.accent}>{daysLeft(season.ends_at)}</Text>
                <Text variant="small">днів</Text>
              </View>
            </Row>
            <Text variant="muted">
              {cycle ? "Головний таймер підготовки до НМТ." : "Проходь тести, набирай XP і відкривай віхи прогресу без оплат."}
            </Text>
            <Row style={{ justifyContent: "space-between" }}>
              <Text variant="small">{formatDate(season.starts_at)}</Text>
              <Text variant="small">{percentElapsed(season.starts_at, season.ends_at)}% часу</Text>
              <Text variant="small">{formatDate(season.ends_at)}</Text>
            </Row>
            <ProgressBar percent={percentElapsed(season.starts_at, season.ends_at)} />
            {!cycle ? (
              <>
                <Text variant="small">{fmt(xp)} XP у події · {Math.min(100, Math.round((xp / maxXp) * 100))}% до останньої віхи</Text>
                <ProgressBar percent={(xp / maxXp) * 100} color={c.violet} height={6} />
                {tiers.map((t) => {
                  const reached = xp >= t.xp_required;
                  return (
                    <Row key={t.id} style={{ justifyContent: "space-between" }}>
                      <Text>{reached ? "🏆" : "🔒"} {fmt(t.xp_required)} XP</Text>
                      <Text variant="small" color={reached ? c.accent : undefined}>{reached ? "Віха відкрита" : `${fmt(t.xp_required - xp)} XP залишилось`}</Text>
                    </Row>
                  );
                })}
              </>
            ) : null}
          </Card>
        );
      })}
    </Screen>
  );
}
