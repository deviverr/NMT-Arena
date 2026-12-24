import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { View } from "react-native";
import { WebView } from "react-native-webview";
import { api } from "@/lib/api";
import { config } from "@/lib/config";
import { useColors } from "@/lib/theme";
import { Text } from "./ui";

type Capabilities = { email: boolean; captcha_site_key: string | null };
let cached: Capabilities | null = null;

/** Server auth capabilities (email sending, Turnstile site key), cached for the app session. */
export function useAuthCapabilities() {
  const [caps, setCaps] = useState<Capabilities | null>(cached);
  useEffect(() => {
    if (cached) return;
    void api<Capabilities>("/api/auth/capabilities", { auth: false })
      .then((c) => {
        cached = c;
        setCaps(c);
      })
      .catch(() => setCaps({ email: false, captcha_site_key: null }));
  }, []);
  return caps;
}

export type CaptchaHandle = { reset: () => void };

/**
 * Cloudflare Turnstile for GoTrue auth calls. The widget only runs on the site's own hostname,
 * so it is the site's bare /mobile/captcha page inside a small WebView; the single-use token
 * comes back through postMessage. Renders nothing when captcha is off on the server.
 */
export const Captcha = forwardRef<CaptchaHandle, { onToken: (token: string) => void; siteKey: string | null }>(function Captcha({ onToken, siteKey }, ref) {
  const c = useColors();
  const web = useRef<WebView>(null);
  const [failed, setFailed] = useState(false);
  const onTokenRef = useRef(onToken);
  useEffect(() => {
    onTokenRef.current = onToken;
  });

  useImperativeHandle(ref, () => ({
    reset: () => {
      onTokenRef.current("");
      web.current?.injectJavaScript("window.nmtReset && window.nmtReset(); true;");
    }
  }));

  const onMessage = useCallback((raw: string) => {
    try {
      const m = JSON.parse(raw) as { type?: string; token?: string };
      if (m.type === "token") {
        setFailed(false);
        onTokenRef.current(typeof m.token === "string" ? m.token : "");
      } else if (m.type === "error") setFailed(true);
    } catch {
      /* ignore */
    }
  }, []);

  if (!siteKey) return null;
  return (
    <View style={{ gap: 4 }}>
      <View style={{ height: 72, borderRadius: 12, overflow: "hidden" }}>
        <WebView
          ref={web}
          source={{ uri: `${config.apiUrl}/mobile/captcha` }}
          originWhitelist={["https://*", "http://localhost*"]}
          onMessage={(e) => {
            if (e.nativeEvent.url.startsWith(config.apiUrl)) onMessage(e.nativeEvent.data);
          }}
          onError={() => setFailed(true)}
          style={{ backgroundColor: "transparent" }}
          scrollEnabled={false}
          setSupportMultipleWindows={false}
        />
      </View>
      {failed ? <Text variant="small" color={c.amber}>Перевірка Cloudflare не завантажилась. Перевір інтернет або вимкни VPN і спробуй ще раз.</Text> : null}
    </View>
  );
});
