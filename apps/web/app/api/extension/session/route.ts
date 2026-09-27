import { NextResponse } from "next/server";
import type { ExtensionSession } from "@nmt-arena/shared";
import { createAnonSupabase, createServerSupabase, createServiceSupabase } from "@/lib/supabase/server";
import { ensureProfile } from "@/lib/auth/ensure-profile";
import { getSiteOrigin } from "@/lib/env";
import { NO_STORE, jsonError, serverError } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

// Called by the extension's auth content script running on our own site, with the site's
// cookies. Cross-origin callers are refused (and never get CORS headers).
//
// Signed out: 204 (extension v2) — beta popup callers that send `?format=beta` get
// `{ authed: false }`. Signed in: ExtensionSession + beta fields { authed, token, userId }.
export async function GET(request: Request) {
  const origin = request.headers.get("origin");
  const allowed = [getSiteOrigin(), new URL(request.url).origin];
  if (origin && !allowed.includes(origin)) return jsonError("Джерело запиту не дозволене", 403, NO_STORE);
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return jsonError("Джерело запиту не дозволене", 403, NO_STORE);
  }
  const beta = new URL(request.url).searchParams.get("format") === "beta";

  try {
    const supabase = createServerSupabase();
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) {
      return beta ? NextResponse.json({ authed: false }, { headers: NO_STORE }) : new NextResponse(null, { status: 204, headers: NO_STORE });
    }
    const { data: sessionData } = await supabase.auth.getSession();
    const session = sessionData.session;
    if (!session || session.user.id !== userData.user.id) return jsonError("Потрібна авторизація", 401, NO_STORE);

    const service = createServiceSupabase();
    await ensureProfile(service, userData.user).catch(() => undefined);
    const { data: profile, error } = await service.from("profiles").select("username").eq("id", userData.user.id).single();
    if (error) throw error;

    // The extension gets its OWN GoTrue session (separate refresh-token family), so its
    // background refreshes never collide with the site's cookie session (reuse detection
    // would otherwise revoke one of them). Falls back to a short-lived access token only.
    const own = await mintExtensionSession(service, userData.user.id, userData.user.email ?? null);
    const tokens = own ?? {
      access_token: session.access_token,
      refresh_token: "",
      expires_at: session.expires_at ?? Math.floor(Date.now() / 1000) + (session.expires_in ?? 3600)
    };

    const body: ExtensionSession & { authed: true; token: string; userId: string } = {
      ...tokens,
      user: { id: userData.user.id, username: profile.username },
      authed: true,
      token: tokens.access_token,
      userId: userData.user.id
    };
    return NextResponse.json(body, { headers: NO_STORE });
  } catch (error) {
    return serverError("extension/session", error, NO_STORE);
  }
}

async function mintExtensionSession(
  service: ReturnType<typeof createServiceSupabase>,
  userId: string,
  email: string | null
): Promise<{ access_token: string; refresh_token: string; expires_at: number } | null> {
  if (!email) return null;
  if (!rateLimit(`extension-session:${userId}`, 12, 3600).ok) return null;
  try {
    const { data: link, error: linkError } = await service.auth.admin.generateLink({ type: "magiclink", email });
    const tokenHash = link?.properties?.hashed_token;
    if (linkError || !tokenHash) return null;
    const { data, error } = await createAnonSupabase().auth.verifyOtp({ type: "magiclink", token_hash: tokenHash });
    const minted = data.session;
    if (error || !minted || minted.user.id !== userId) return null;
    return {
      access_token: minted.access_token,
      refresh_token: minted.refresh_token,
      expires_at: minted.expires_at ?? Math.floor(Date.now() / 1000) + (minted.expires_in ?? 3600)
    };
  } catch {
    return null;
  }
}
