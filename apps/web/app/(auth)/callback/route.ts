import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createServiceSupabase } from "@/lib/supabase/server";
import { ensureProfile } from "@/lib/auth/ensure-profile";
import { getServerEnv } from "@/lib/env";
import { getRequestOrigin } from "@/lib/site-url";
import { safeRelativePath } from "@/lib/redirect";
import { TERMS_VERSION } from "@nmt-arena/shared";

const noStoreFetch: typeof fetch = (input, init) => fetch(input, { ...init, cache: "no-store" });

const OTP_TYPES = new Set<EmailOtpType>(["signup", "email", "recovery", "invite", "magiclink", "email_change"]);

// Single landing point for every auth redirect:
//  - OAuth / PKCE email links:        ?code=...
//  - our email templates (any device): ?token_hash=...&type=signup|email|recovery|email_change|invite|magiclink
//  - GoTrue errors:                    ?error=...&error_code=...&error_description=...
//  - implicit-flow links put tokens in #access_token=..., which never reaches the server: we
//    redirect to /confirm (browsers keep the fragment across redirects) where the client
//    stores the session and comes back here.
//  - plain /callback after a password sign-in (session already in cookies).
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const params = url.searchParams;
  const code = params.get("code");
  const tokenHash = params.get("token_hash");
  const otpType = params.get("type") as EmailOtpType | null;
  const origin = getRequestOrigin(request);

  const isRecovery = otpType === "recovery" || (params.get("next") ?? "").startsWith("/reset");
  const safeNext = isRecovery ? "/reset" : safeRelativePath(params.get("next"));
  const target = new URL(safeNext, origin);
  // Defence in depth: never leave our origin even if the guard is bypassed.
  if (target.origin !== new URL(origin).origin) target.href = new URL("/profile/me", origin).href;
  if (!isRecovery) target.searchParams.set("welcome", "1");

  const fail = (errorCode: string, description?: string | null) => {
    const dest = new URL(isRecovery ? "/forgot-password" : "/login", origin);
    dest.searchParams.set("error_code", errorCode);
    if (description) dest.searchParams.set("error_description", description.slice(0, 200));
    return NextResponse.redirect(dest);
  };

  const redirectError = params.get("error_code") ?? params.get("error");
  if (redirectError) return fail(redirectError, params.get("error_description"));

  const response = NextResponse.redirect(target);
  const { supabaseUrl, supabaseAnonKey, supabaseAuthCookieName } = getServerEnv();

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    global: { fetch: noStoreFetch },
    cookieOptions: { name: supabaseAuthCookieName },
    cookies: {
      get: (name) => request.cookies.get(name)?.value,
      set: (name, value, options) => {
        response.cookies.set({ name, value, ...options });
      },
      remove: (name, options) => {
        response.cookies.set({ name, value: "", ...options });
      }
    }
  });

  if (tokenHash && otpType && OTP_TYPES.has(otpType)) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: otpType });
    if (error) return fail(error.code ?? "otp_expired", error.message);
  } else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) return fail(error.code ?? "flow_state_not_found", error.message);
  }

  const { data } = await supabase.auth.getUser();
  if (data.user) {
    // Use service role for the profile insert so RLS doesn't interfere - same pattern
    // as /api/auth/ensure-profile used by the extension.
    const service = createServiceSupabase();
    await ensureProfile(service, data.user);
    if (isRecovery) return response;
    // Consent gate: users who have not accepted the current terms go through /welcome first.
    const { data: consent } = await service.from("profiles").select("terms_version").eq("id", data.user.id).maybeSingle();
    if (consent && consent.terms_version !== TERMS_VERSION) {
      const welcome = new URL("/welcome", origin);
      // Without a requested page a new student goes on to /install (the default of /welcome).
      if (params.get("next")) welcome.searchParams.set("next", safeNext);
      response.headers.set("location", welcome.href);
    }
    return response;
  }

  // No session and nothing to exchange: maybe an implicit-flow link (#access_token=...).
  const confirm = new URL("/confirm", origin);
  if (isRecovery || params.get("next")) confirm.searchParams.set("next", safeNext);
  return NextResponse.redirect(confirm);
}
