import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { getServerEnv } from "@/lib/env";

const noStoreFetch: typeof fetch = (input, init) => fetch(input, { ...init, cache: "no-store" });

function redirectHome(request: NextRequest) {
  const url = request.nextUrl.clone();
  url.pathname = "/";
  url.search = "";
  return NextResponse.redirect(url);
}

// 1. Refreshes the Supabase session on every page request and writes rotated auth cookies
//    back (standard @supabase/ssr pattern; without it an expired 1h token drops the session).
// 2. Gates /admin/** to profiles.is_admin via get_my_profile(). /admin/telegram is the
//    Telegram mini-app, authenticated per request by signed initData instead of cookies.
export async function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const isAdminPath = (path === "/admin" || path.startsWith("/admin/")) && !path.startsWith("/admin/telegram");
  let response = NextResponse.next({ request: { headers: request.headers } });
  const { supabaseUrl, supabaseAnonKey, supabaseAuthCookieName } = getServerEnv();
  if (!supabaseUrl || !supabaseAnonKey) return isAdminPath ? redirectHome(request) : response;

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

  let userId: string | null = null;
  try {
    const { data } = await supabase.auth.getUser();
    userId = data.user?.id ?? null;
  } catch {
    userId = null;
  }

  if (isAdminPath) {
    if (!userId) return redirectHome(request);
    const { data: profile, error } = await supabase.rpc("get_my_profile").maybeSingle();
    if (error || !(profile as { is_admin?: boolean } | null)?.is_admin) return redirectHome(request);
    response.headers.set("Cache-Control", "no-store");
  }
  return response;
}

export const config = {
  // Pages only: skip static assets and API routes that authenticate by Bearer token or secret.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|api/(?:og|spots|webhooks|cron|health|me|attempts|sessions|donations|payments/callback|extension/dashboard|extension/summary)(?:/|$)|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml|webmanifest)$).*)"
  ]
};
