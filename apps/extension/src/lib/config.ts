export const API_URL: string = __NMT_API_URL__;
export const SUPABASE_URL: string = __NMT_SUPABASE_URL__;
export const SUPABASE_ANON_KEY: string = __NMT_SUPABASE_ANON_KEY__;
export const IS_DEV: boolean = __NMT_DEV__;
export const PRIVACY_URL = "https://nmt-arena.fun/privacy-policy";

export const siteUrl = (path: string) => `${API_URL}${path}`;
