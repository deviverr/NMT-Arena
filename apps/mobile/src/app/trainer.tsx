import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Linking, Modal, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import { WebView } from "react-native-webview";
import type { ShouldStartLoadRequest } from "react-native-webview/lib/WebViewTypes";
import * as Haptics from "expo-haptics";
import { badges } from "@nmt-arena/shared";
import { Button, Card, Icon, Row, Text } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { clock, fmt } from "@/lib/format";
import { useColors } from "@/lib/theme";
import { TRACKER_PAGE_JS, TRACKER_XHR_JS } from "@/trainer/generated/bundles";
import { isTrainerUrl, parsePageMessage } from "@/trainer/protocol";
import { useTrainer, type TrainerState } from "@/trainer/use-trainer";
import { ZNO_HOME } from "@/lib/subjects";
import { goBack, goHome } from "@/lib/links";

/**
 * In-app trainer: zno.osvita.ua in a WebView with the NMT Arena tracker injected (the mobile
 * equivalent of the browser extension). Only zno.osvita.ua pages load here; other links open
 * in the system browser.
 */
export default function TrainerScreen() {
  const params = useLocalSearchParams<{ url?: string }>();
  const startUrl = params.url && isTrainerUrl(params.url) ? params.url : ZNO_HOME;
  const insets = useSafeAreaInsets();
  const c = useColors();
  const { session } = useAuth();
  const web = useRef<WebView>(null);
  const [canGoBack, setCanGoBack] = useState(false);
  const [loading, setLoading] = useState(true);
  const { state, onPageMessage, dismissResult, retry } = useTrainer(session?.user.id ?? null, () => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
  });

  function allowNavigation(request: ShouldStartLoadRequest) {
    if (isTrainerUrl(request.url) || request.url === "about:blank") return true;
    // Embedded frames (ads, videos) stay inside the page; only a user leaving zno.osvita.ua
    // in the main frame goes to the system browser.
    if (request.isTopFrame === false) return true;
    if (/^https?:/.test(request.url)) void Linking.openURL(request.url);
    return false;
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <Row style={{ paddingHorizontal: 8, paddingVertical: 6, gap: 4 }}>
        <Pressable accessibilityLabel="Закрити тренування" hitSlop={8} onPress={() => goBack("/train")} style={{ padding: 8 }}>
          <Icon name="close" size={26} />
        </Pressable>
        <Pressable accessibilityLabel="Назад на сторінці" disabled={!canGoBack} hitSlop={8} onPress={() => web.current?.goBack()} style={{ padding: 8, opacity: canGoBack ? 1 : 0.3 }}>
          <Icon name="chevron-back" size={24} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text variant="h3" numberOfLines={1}>{state.title ?? "zno.osvita.ua"}</Text>
          <Text variant="small" numberOfLines={1}>НМТ Арена · тренування</Text>
        </View>
        <Pressable accessibilityLabel="Оновити сторінку" hitSlop={8} onPress={() => web.current?.reload()} style={{ padding: 8 }}>
          <Icon name="refresh" size={22} />
        </Pressable>
      </Row>
      <Hud state={state} onRetry={retry} />
      <View style={{ flex: 1 }}>
        <WebView
          ref={web}
          source={{ uri: startUrl }}
          // The page tracker is injected at document start (it waits for DOMContentLoaded) so it
          // doesn't depend on zno.osvita.ua's ads finishing to load; the post-load injection is a
          // fallback for engines that skip document-start scripts. It installs itself only once.
          injectedJavaScriptBeforeContentLoaded={`${TRACKER_XHR_JS}\n${TRACKER_PAGE_JS}`}
          injectedJavaScriptBeforeContentLoadedForMainFrameOnly
          injectedJavaScript={TRACKER_PAGE_JS}
          injectedJavaScriptForMainFrameOnly
          onMessage={(event) => {
            // Only the zno.osvita.ua main frame may talk to the app.
            if (!isTrainerUrl(event.nativeEvent.url)) return;
            const message = parsePageMessage(event.nativeEvent.data);
            if (message) onPageMessage(message);
          }}
          onShouldStartLoadWithRequest={allowNavigation}
          onNavigationStateChange={(nav) => setCanGoBack(nav.canGoBack)}
          onLoadStart={() => setLoading(true)}
          onLoadEnd={() => setLoading(false)}
          originWhitelist={["https://*"]}
          setSupportMultipleWindows={false}
          javaScriptCanOpenWindowsAutomatically={false}
          allowsBackForwardNavigationGestures
          pullToRefreshEnabled
          sharedCookiesEnabled={false}
          applicationNameForUserAgent="NMTArenaApp/1.0"
          style={{ flex: 1, backgroundColor: c.bg }}
        />
        {loading ? (
          <View pointerEvents="none" style={{ position: "absolute", top: 12, alignSelf: "center" }}>
            <ActivityIndicator color={c.accent} />
          </View>
        ) : null}
      </View>
      <ResultSheet state={state} onClose={dismissResult} bottom={insets.bottom} />
    </View>
  );
}

function Hud({ state, onRetry }: { state: TrainerState; onRetry: () => void }) {
  const c = useColors();
  const [now, setNow] = useState(() => Date.now());
  const ticking = state.phase === "active" && state.startedAt !== null;
  useEffect(() => {
    if (!ticking) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [ticking]);

  if (state.phase === "browsing" && !state.message) {
    return (
      <View style={{ backgroundColor: c.accentSoft, paddingHorizontal: 14, paddingVertical: 8 }}>
        <Text variant="small" color={c.accentSoftFg}>Обери пробний тест — XP нараховується автоматично після завершення.</Text>
      </View>
    );
  }
  const status: Record<TrainerState["phase"], { label: string; color: string }> = {
    browsing: { label: "Огляд", color: c.subtle },
    unsupported: { label: "Без XP", color: c.amber },
    login: { label: "Потрібен вхід", color: c.amber },
    starting: { label: "Старт…", color: c.sky },
    active: { label: "Тест триває", color: c.accent },
    sending: { label: "Надсилаю…", color: c.sky },
    unsent: { label: "Не надіслано", color: c.amber },
    done: { label: "Завершено", color: c.accent },
    error: { label: "Помилка", color: c.danger }
  };
  const s = status[state.phase];
  const elapsed = state.startedAt ? Math.floor((now - state.startedAt) / 1000) : 0;
  return (
    <View style={{ backgroundColor: c.card, borderBottomWidth: 1, borderColor: c.line, paddingHorizontal: 14, paddingVertical: 8, gap: 4 }}>
      <Row style={{ justifyContent: "space-between" }}>
        <Row gap={6}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: s.color }} />
          <Text style={{ fontWeight: "900" }} color={s.color}>{s.label}</Text>
        </Row>
        {state.startedAt ? <Text style={{ fontWeight: "900", fontVariant: ["tabular-nums"] }}>⏱ {clock(elapsed)}</Text> : null}
        {state.questionCount ? <Text variant="small">✍️ {state.answered}/{state.questionCount}</Text> : null}
        <Text variant="small" color={state.aiWarning ? c.danger : state.distractions ? c.amber : c.accent}>
          {state.aiWarning ? "🤖 ШІ" : state.distractions ? `⚠️ ${state.distractions}` : "✅ Чесно"}
        </Text>
      </Row>
      {state.message ? <Text variant="small">{state.message}</Text> : null}
      {state.phase === "login" ? <Button title="Увійти" small onPress={() => router.push("/login")} /> : null}
      {state.phase === "unsent" ? <Button title="Надіслати ще раз" small onPress={onRetry} /> : null}
    </View>
  );
}

function badgeLabel(slug: string) {
  const b = badges.find((x) => x.slug === slug);
  return b ? `${b.emoji} ${b.nameUa}` : slug;
}

function ResultSheet({ state, onClose, bottom }: { state: TrainerState; onClose: () => void; bottom: number }) {
  const c = useColors();
  const r = state.result;
  if (!r) return null;
  const status = r.integrity.status;
  const coins = r.coins_earned ?? 0;
  return (
    <Modal transparent animationType="slide" visible onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.35)" }} onPress={onClose} />
      <View style={{ backgroundColor: c.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, paddingBottom: bottom + 20, gap: 12 }}>
        <Text style={{ fontSize: 44, textAlign: "center" }}>{status === "voided" ? "🚫" : status === "reduced" ? "⚠️" : "🎉"}</Text>
        <Text variant="title" style={{ textAlign: "center" }}>
          {status === "voided" ? "Сесію не зараховано" : coins > 0 ? `+${r.xp_earned} XP · +${coins} ₴` : `+${r.xp_earned} XP`}
        </Text>
        <Text variant="muted" style={{ textAlign: "center" }}>Результат: {r.score} з {r.total} · {r.rank} · стрік {r.streak}</Text>
        <Card tone={status === "clean" ? "accent" : "danger"}>
          <Text>{r.integrity.message}</Text>
          {r.integrity.sanction_until ? <Text variant="small">Обмеження до {new Date(r.integrity.sanction_until).toLocaleString("uk-UA")}</Text> : null}
        </Card>
        {r.daily_challenge.won ? <Text style={{ fontWeight: "800" }}>🏅 Щоденний виклик: +{r.daily_challenge.xp} XP</Text> : null}
        {r.badges_earned.length ? <Text style={{ fontWeight: "800" }}>Нові бейджі: {r.badges_earned.map(badgeLabel).join(", ")}</Text> : null}
        {typeof r.new_coin_balance === "number" ? <Text variant="small">Баланс: ₴ {fmt(r.new_coin_balance)} · усього {fmt(r.new_total_xp)} XP</Text> : null}
        <Button title="Ще тест" icon="refresh" onPress={onClose} />
        <Button title="На головну" variant="secondary" onPress={goHome} />
      </View>
    </Modal>
  );
}
