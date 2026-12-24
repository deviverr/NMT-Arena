import { AppState } from "react-native";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@nmt-arena/supabase";
import { config } from "./config";
import { secureStorage } from "./secure-storage";

export const supabase = createClient<Database>(config.supabaseUrl, config.supabaseAnonKey || "missing-anon-key", {
  auth: {
    storage: secureStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    flowType: "pkce"
  }
});

// Refresh tokens only while the app is in the foreground.
AppState.addEventListener("change", (state) => {
  if (state === "active") void supabase.auth.startAutoRefresh();
  else void supabase.auth.stopAutoRefresh();
});

export type Supa = typeof supabase;
