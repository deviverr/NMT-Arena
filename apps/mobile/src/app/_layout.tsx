import { useEffect } from "react";
import { useColorScheme } from "react-native";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, router, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import * as Notifications from "expo-notifications";
import { StatusBar } from "expo-status-bar";
import { AuthProvider, useAuth } from "@/lib/auth";
import { linkFromNotification } from "@/lib/push";
import { openAppLink } from "@/lib/links";
import { palette } from "@/lib/theme";

void SplashScreen.preventAutoHideAsync();

function Gate() {
  const { ready, session, needsConsent } = useAuth();
  const segments = useSegments();

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  // Terms + age consent is required before using the account (same rule as the site's /welcome).
  useEffect(() => {
    if (!ready || !session) return;
    const onWelcome = segments[0] === "welcome";
    if (needsConsent && !onWelcome) router.replace("/welcome");
  }, [ready, session, needsConsent, segments]);

  // Tapping a push notification opens the matching screen.
  const lastResponse = Notifications.useLastNotificationResponse();
  useEffect(() => {
    const link = linkFromNotification(lastResponse ?? null);
    if (link && ready) openAppLink(link);
  }, [lastResponse, ready]);

  return null;
}

export default function RootLayout() {
  const scheme = useColorScheme();
  const dark = scheme === "dark";
  const c = dark ? palette.dark : palette.light;
  const base = dark ? DarkTheme : DefaultTheme;
  const theme = { ...base, colors: { ...base.colors, primary: c.accent, background: c.bg, card: c.card, text: c.fg, border: c.line } };

  return (
    <ThemeProvider value={theme}>
      <AuthProvider>
        <Gate />
        <StatusBar style="auto" />
        <Stack
          screenOptions={{
            headerBackButtonDisplayMode: "minimal",
            headerTintColor: c.accent,
            headerTitleStyle: { fontWeight: "800", color: c.fg },
            headerLargeTitleStyle: { fontWeight: "900", color: c.fg },
            headerShadowVisible: false,
            headerStyle: { backgroundColor: c.bg },
            contentStyle: { backgroundColor: c.bg }
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false, title: "Головна" }} />
          <Stack.Screen name="login" options={{ presentation: "modal", title: "Вхід" }} />
          <Stack.Screen name="welcome" options={{ title: "Ласкаво просимо", gestureEnabled: false, headerBackVisible: false }} />
          <Stack.Screen name="trainer" options={{ presentation: "fullScreenModal", headerShown: false }} />
          <Stack.Screen name="auth-callback" options={{ headerShown: false }} />
          <Stack.Screen name="profile/[username]" options={{ title: "Профіль" }} />
          <Stack.Screen name="profile/edit" options={{ title: "Редагувати профіль" }} />
          <Stack.Screen name="friends" options={{ title: "Друзі" }} />
          <Stack.Screen name="groups/index" options={{ title: "Групи" }} />
          <Stack.Screen name="groups/[id]" options={{ title: "Група" }} />
          <Stack.Screen name="duels" options={{ title: "Дуелі" }} />
          <Stack.Screen name="challenges" options={{ title: "Виклики та квести" }} />
          <Stack.Screen name="badges" options={{ title: "Бейджі" }} />
          <Stack.Screen name="seasons" options={{ title: "Сезони" }} />
          <Stack.Screen name="stats" options={{ title: "Статистика" }} />
          <Stack.Screen name="inventory" options={{ title: "Інвентар" }} />
          <Stack.Screen name="notifications" options={{ title: "Сповіщення" }} />
          <Stack.Screen name="settings" options={{ title: "Налаштування" }} />
          <Stack.Screen name="web" options={{ title: "" }} />
        </Stack>
      </AuthProvider>
    </ThemeProvider>
  );
}
