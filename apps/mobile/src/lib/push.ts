import { Platform } from "react-native";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { api } from "./api";
import { config } from "./config";

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false })
});

let currentToken: string | null = null;

/**
 * Asks for notification permission (once; the OS remembers the answer) and registers this
 * device's Expo push token with the server. Silently skipped on simulators without push
 * support, without an EAS project id, or when the user declines.
 */
export async function registerForPush(): Promise<string | null> {
  try {
    if (!Device.isDevice || !config.easProjectId) return null;
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: "НМТ Арена",
        importance: Notifications.AndroidImportance.DEFAULT,
        lightColor: "#1B8A4C"
      });
    }
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== "granted") status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== "granted") return null;
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: config.easProjectId });
    await api("/api/push", { method: "POST", body: { token, platform: Platform.OS === "ios" ? "ios" : "android" } });
    currentToken = token;
    return token;
  } catch {
    return null;
  }
}

export async function unregisterPush() {
  if (!currentToken) return;
  const token = currentToken;
  currentToken = null;
  await api("/api/push", { method: "DELETE", body: { token } });
}

/** Maps a notification's web link (e.g. "/duels", "/profile/ann") to an app route. */
export function linkFromNotification(response: Notifications.NotificationResponse | null): string | null {
  const link = response?.notification.request.content.data?.link;
  return typeof link === "string" && link.startsWith("/") ? link : null;
}
