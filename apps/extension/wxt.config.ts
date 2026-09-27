import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { loadEnv } from "vite";
import { defineConfig } from "wxt";

/**
 * Build-time configuration.
 *   VITE_API_URL            default https://nmt-arena.fun            (dev: http://localhost:3100)
 *   VITE_SUPABASE_URL       default https://api.nmt-arena.fun        (dev: http://localhost:8000)
 *   VITE_SUPABASE_ANON_KEY  public anon key — REQUIRED for production builds
 *   (WXT_API_URL / WXT_SUPABASE_URL / WXT_SUPABASE_ANON_KEY are accepted as aliases)
 *                           (dev builds fall back to ANON_KEY from the repo's .env.docker)
 */
function resolveBuildConfig(mode: string) {
  const fileEnv = loadEnv(mode, __dirname, ["VITE_", "WXT_"]);
  const merged = { ...fileEnv, ...pickEnv(process.env) };
  // Accept both VITE_* and WXT_* names (VITE_* wins).
  const env = {
    VITE_API_URL: merged.VITE_API_URL || merged.WXT_API_URL,
    VITE_SUPABASE_URL: merged.VITE_SUPABASE_URL || merged.WXT_SUPABASE_URL,
    VITE_SUPABASE_ANON_KEY: merged.VITE_SUPABASE_ANON_KEY || merged.WXT_SUPABASE_ANON_KEY
  };
  const dev = mode === "development";
  const apiUrl = stripSlash(env.VITE_API_URL || (dev ? "http://localhost:3100" : "https://nmt-arena.fun"));
  const supabaseUrl = stripSlash(env.VITE_SUPABASE_URL || (dev ? "http://localhost:8000" : "https://api.nmt-arena.fun"));
  let anonKey = env.VITE_SUPABASE_ANON_KEY || "";
  if (!anonKey && dev) anonKey = readDockerAnonKey() ?? "";
  const isBuild = process.argv.some((a) => a === "build" || a === "zip");
  if (!anonKey && !isBuild) {
    console.warn("[nmt-arena] VITE_SUPABASE_ANON_KEY not set — ok for `wxt prepare`, required for builds.");
  } else if (!anonKey) {
    throw new Error(
      `[nmt-arena] VITE_SUPABASE_ANON_KEY is not set (mode=${mode}). ` +
        "Set it in the environment or apps/extension/.env.production.local before building."
    );
  }
  if (!dev) {
    for (const [name, value] of [["VITE_API_URL", apiUrl], ["VITE_SUPABASE_URL", supabaseUrl]] as const) {
      const url = new URL(value);
      if (url.protocol !== "https:" || /^(localhost|127\.|0\.0\.0\.0)/.test(url.hostname)) {
        throw new Error(`[nmt-arena] ${name} must be a public https URL in production builds (got ${value}).`);
      }
    }
  }
  return { dev, apiUrl, supabaseUrl, anonKey };
}

function pickEnv(source: NodeJS.ProcessEnv) {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(source)) if ((key.startsWith("VITE_") || key.startsWith("WXT_")) && value) out[key] = value;
  return out;
}

function stripSlash(value: string) {
  return value.replace(/\/+$/, "");
}

function readDockerAnonKey(): string | null {
  const file = resolve(__dirname, "../../.env.docker");
  if (!existsSync(file)) return null;
  const match = readFileSync(file, "utf8").match(/^ANON_KEY=(.+)$/m);
  return match?.[1]?.trim().replace(/^["']|["']$/g, "") || null;
}

const originPattern = (url: string) => `${new URL(url).origin}/*`;

export default defineConfig({
  srcDir: "src",
  modules: ["@wxt-dev/module-react"],
  manifest: ({ browser, mode }) => {
    const cfg = resolveBuildConfig(mode);
    const hostPermissions = [
      ...new Set(["https://zno.osvita.ua/*", originPattern(cfg.apiUrl), originPattern(cfg.supabaseUrl)])
    ];
    return {
      name: "NMT Arena",
      short_name: "NMT Arena",
      description: "Готуйся до НМТ як в грі: XP, стріки, бейджі та лідерборд — прямо під час тестів на zno.osvita.ua.",
      homepage_url: "https://nmt-arena.fun",
      permissions: ["storage"],
      optional_permissions: ["tabs"],
      host_permissions: hostPermissions,
      icons: { 16: "icons/icon-16.png", 32: "icons/icon-32.png", 48: "icons/icon-48.png", 128: "icons/icon-128.png" },
      action: {
        default_title: "NMT Arena",
        default_icon: { 16: "icons/icon-16.png", 32: "icons/icon-32.png", 48: "icons/icon-48.png", 128: "icons/icon-128.png" }
      },
      // content_scripts[].world = "MAIN" (XHR result tap) needs Chrome 111+.
      ...(browser === "chrome" ? { minimum_chrome_version: "111" } : {}),
      ...(browser === "firefox"
        ? {
            browser_specific_settings: {
              gecko: {
                id: "extension@nmt-arena.fun",
                strict_min_version: "140.0",
                data_collection_permissions: {
                  required: ["authenticationInfo", "websiteActivity", "websiteContent"]
                }
              }
            }
          }
        : {})
    };
  },
  hooks: {
    "build:manifestGenerated": (wxt, manifest) => {
      const cfg = resolveBuildConfig(wxt.config.mode);
      // The auth bridge runs only on the NMT Arena site origin (localhost only in dev builds).
      const siteMatch = originPattern(cfg.apiUrl);
      for (const script of manifest.content_scripts ?? []) {
        if (script.js?.some((file) => file.includes("auth"))) script.matches = [siteMatch];
      }
      if (!cfg.dev) {
        const serialized = JSON.stringify(manifest);
        if (/localhost|127\.0\.0\.1/.test(serialized)) throw new Error("[nmt-arena] localhost leaked into a production manifest");
      }
    }
  },
  vite: (env) => {
    const cfg = resolveBuildConfig(env.mode);
    return {
      define: {
        __NMT_API_URL__: JSON.stringify(cfg.apiUrl),
        __NMT_SUPABASE_URL__: JSON.stringify(cfg.supabaseUrl),
        __NMT_SUPABASE_ANON_KEY__: JSON.stringify(cfg.anonKey),
        __NMT_DEV__: JSON.stringify(cfg.dev)
      }
    };
  },
  zip: {
    artifactTemplate: "nmt-arena-{{version}}-{{browser}}{{modeSuffix}}.zip"
  }
});
