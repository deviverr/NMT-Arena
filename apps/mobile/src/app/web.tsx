import { useState } from "react";
import { ActivityIndicator, Linking, View } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { WebView } from "react-native-webview";
import { config } from "@/lib/config";
import { openAppLink } from "@/lib/links";
import { useColors } from "@/lib/theme";

/**
 * Informational pages from the website (resources, legal, FAQ, support). Links to other site
 * pages stay here or jump to their native screen; external links open in the system browser.
 */
export default function WebPage() {
  const c = useColors();
  const { path = "/", title } = useLocalSearchParams<{ path?: string; title?: string }>();
  const safePath = path.startsWith("/") && !path.startsWith("//") ? path : "/";
  const [loading, setLoading] = useState(true);
  const [pageTitle, setPageTitle] = useState(title ?? "");
  const origin = new URL(config.apiUrl).origin;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Stack.Screen options={{ title: title ?? pageTitle }} />
      <WebView
        source={{ uri: `${config.apiUrl}${safePath}` }}
        // The site leaves out ads when it sees this name.
        applicationNameForUserAgent="NMTArenaApp"
        onShouldStartLoadWithRequest={(req) => {
          let url: URL;
          try {
            url = new URL(req.url);
          } catch {
            return false;
          }
          if (url.origin !== origin) {
            if (/^https?:|^mailto:/.test(req.url)) void Linking.openURL(req.url);
            return false;
          }
          // Pages with a native screen open natively (keeps login / shop inside the app).
          if (/^\/(login|shop|profile|friends|groups|duels|leaderboard|inventory|settings|install|challenges|badges|seasons|stats)(\/|$)/.test(url.pathname) && req.isTopFrame && url.pathname !== safePath) {
            openAppLink(url.pathname + url.search);
            return false;
          }
          return true;
        }}
        onLoadEnd={() => setLoading(false)}
        onNavigationStateChange={(nav) => !title && setPageTitle(nav.title.replace(/\s*[|·–-]\s*НМТ Арена.*$/, ""))}
        setSupportMultipleWindows={false}
        style={{ flex: 1, backgroundColor: c.bg }}
      />
      {loading ? <ActivityIndicator style={{ position: "absolute", top: 20, alignSelf: "center" }} color={c.accent} /> : null}
    </View>
  );
}
