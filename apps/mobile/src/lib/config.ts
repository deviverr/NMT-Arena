import Constants from "expo-constants";

type Extra = {
  apiUrl: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
  revenueCatIosKey: string;
  revenueCatAndroidKey: string;
  variant: string;
  eas?: { projectId?: string };
};

const extra = (Constants.expoConfig?.extra ?? {}) as Partial<Extra>;

export const config = {
  apiUrl: (extra.apiUrl ?? "https://nmt-arena.fun").replace(/\/+$/, ""),
  supabaseUrl: (extra.supabaseUrl ?? "https://api.nmt-arena.fun").replace(/\/+$/, ""),
  supabaseAnonKey: extra.supabaseAnonKey ?? "",
  revenueCatIosKey: extra.revenueCatIosKey ?? "",
  revenueCatAndroidKey: extra.revenueCatAndroidKey ?? "",
  variant: extra.variant ?? "production",
  easProjectId: extra.eas?.projectId ?? (Constants.easConfig as { projectId?: string } | undefined)?.projectId ?? ""
};

export const SUPPORT_EMAIL = "support@nmt-arena.fun";
