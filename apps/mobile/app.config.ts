import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ConfigContext, ExpoConfig } from "expo/config";

/**
 * Build-time configuration (EAS env or local shell):
 *   APP_VARIANT                      development | preview | production (default production)
 *   EXPO_PUBLIC_API_URL              site + API routes      (default https://nmt-arena.fun)
 *   EXPO_PUBLIC_SUPABASE_URL         Supabase gateway       (default https://api.nmt-arena.fun)
 *   EXPO_PUBLIC_SUPABASE_ANON_KEY    public anon key — required (dev falls back to ../../.env.docker)
 *   EXPO_PUBLIC_REVENUECAT_IOS_KEY / EXPO_PUBLIC_REVENUECAT_ANDROID_KEY   public SDK keys (IAP)
 *   EAS_PROJECT_ID / EAS_OWNER       default to the devvw/nmt-arena Expo project
 */
const variant = process.env.APP_VARIANT ?? "production";
const dev = variant === "development";

function dockerAnonKey(): string {
  const file = resolve(__dirname, "../../.env.docker");
  if (!existsSync(file)) return "";
  const match = readFileSync(file, "utf8").match(/^ANON_KEY=(.+)$/m);
  return match?.[1]?.trim().replace(/^["']|["']$/g, "") ?? "";
}

const apiUrl = process.env.EXPO_PUBLIC_API_URL || (dev ? "http://localhost:3000" : "https://nmt-arena.fun");
const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL || (dev ? "http://localhost:8000" : "https://api.nmt-arena.fun");
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || (dev ? dockerAnonKey() : "");

if (!dev) {
  for (const [name, value] of [["EXPO_PUBLIC_API_URL", apiUrl], ["EXPO_PUBLIC_SUPABASE_URL", supabaseUrl]] as const) {
    if (!value.startsWith("https://")) throw new Error(`[nmt-arena] ${name} must be https in ${variant} builds (got ${value})`);
  }
}

const bundleId = dev ? "fun.nmtarena.app.dev" : "fun.nmtarena.app";
// Expo project (expo.dev/accounts/devvw/projects/nmt-arena); overridable for forks.
const easProjectId = process.env.EAS_PROJECT_ID || "454087a8-e7fe-4396-9db5-22469f280225";

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  // ASCII name (native project / scheme names); users see the Ukrainian display name below.
  name: dev ? "NMT Arena Dev" : "NMT Arena",
  slug: "nmt-arena",
  owner: process.env.EAS_OWNER || "devvw",
  version: "1.0.0",
  orientation: "portrait",
  icon: "./assets/images/icon.png",
  scheme: "nmtarena",
  userInterfaceStyle: "automatic",
  ios: {
    bundleIdentifier: bundleId,
    supportsTablet: true,
    usesAppleSignIn: true,
    config: { usesNonExemptEncryption: false },
    infoPlist: {
      CFBundleDevelopmentRegion: "uk",
      CFBundleDisplayName: dev ? "НМТ Арена dev" : "НМТ Арена",
      CFBundleLocalizations: ["uk"],
      NSPhotoLibraryUsageDescription: "Щоб обрати фото для аватара профілю.",
      NSCameraUsageDescription: "Щоб зробити фото для аватара профілю.",
      ...(dev ? { NSAppTransportSecurity: { NSAllowsLocalNetworking: true, NSAllowsArbitraryLoads: true } } : {})
    }
  },
  android: {
    package: bundleId,
    adaptiveIcon: {
      backgroundColor: "#1E8A4C",
      foregroundImage: "./assets/images/android-icon-foreground.png",
      backgroundImage: "./assets/images/android-icon-background.png",
      monochromeImage: "./assets/images/android-icon-monochrome.png"
    },
    permissions: ["com.android.vending.BILLING"],
    blockedPermissions: ["android.permission.RECORD_AUDIO", "android.permission.SYSTEM_ALERT_WINDOW", "com.google.android.gms.permission.AD_ID"],
    predictiveBackGestureEnabled: false
  },
  locales: { uk: "./locales/uk.json" },
  web: { output: "static", favicon: "./assets/images/favicon.png" },
  plugins: [
    "expo-router",
    [
      "expo-splash-screen",
      { backgroundColor: "#F6FAF7", dark: { backgroundColor: "#0E1512" }, image: "./assets/images/splash-icon.png", imageWidth: 160 }
    ],
    "expo-secure-store",
    "expo-apple-authentication",
    ["expo-notifications", { color: "#1B8A4C" }],
    ["expo-image-picker", { photosPermission: "Щоб обрати фото для аватара профілю.", cameraPermission: "Щоб зробити фото для аватара профілю.", microphonePermission: false }],
    ["expo-build-properties", { android: { usesCleartextTraffic: dev } }]
  ],
  experiments: { typedRoutes: true, reactCompiler: true },
  extra: {
    apiUrl,
    supabaseUrl,
    supabaseAnonKey,
    revenueCatIosKey: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY ?? "",
    revenueCatAndroidKey: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY ?? "",
    variant,
    eas: { projectId: easProjectId }
  }
});
