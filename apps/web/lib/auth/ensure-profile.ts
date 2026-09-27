import type { SupabaseClient, User } from "@supabase/supabase-js";

function usernameFromEmail(email?: string | null) {
  const base = email?.split("@")[0]?.replace(/[^a-zA-Z0-9_]/g, "_").slice(0, 24) || `user_${crypto.randomUUID().slice(0, 8)}`;
  return base.length >= 3 ? base : `${base}_nmt`;
}

function sanitizeUsername(raw: unknown, email?: string | null): string {
  if (typeof raw === "string" && /^[A-Za-z0-9_]{3,32}$/.test(raw)) return raw;
  return usernameFromEmail(email);
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Creates the profile row for a brand-new user from their signup metadata.
// Never overwrites an existing profile (would reset a returning user's chosen handle),
// retries on username collisions (23505) with a random suffix, and gives brand-new
// auth users a brief moment to become visible to profile FK checks.
export async function ensureProfile(supabase: SupabaseClient, user: User): Promise<void> {
  const { data: existing } = await supabase.from("profiles").select("id").eq("id", user.id).maybeSingle();
  if (existing) return;

  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const base = sanitizeUsername(meta.username, user.email);
  const displayName = typeof meta.display_name === "string" && meta.display_name.trim()
    ? meta.display_name.trim()
    : typeof meta.full_name === "string" ? meta.full_name : base;
  const avatarUrl = typeof meta.avatar_url === "string" ? meta.avatar_url : null;
  const region = typeof meta.region === "string" ? meta.region : null;
  const school = typeof meta.school === "string" ? meta.school : null;

  let lastError: unknown = null;
  for (let attempt = 0; attempt < 6; attempt++) {
    const username = attempt === 0 ? base : `${base.slice(0, 26)}_${Math.random().toString(36).slice(2, 6)}`;
    const { error } = await supabase
      .from("profiles")
      .insert({ id: user.id, username, display_name: displayName, avatar_url: avatarUrl, region, school });
    if (!error) return;
    lastError = error;
    if (error.code !== "23505" && error.code !== "23503") throw error;
    await sleep(75 * (attempt + 1));
  }
  throw lastError ?? new Error("Unable to create profile");
}
