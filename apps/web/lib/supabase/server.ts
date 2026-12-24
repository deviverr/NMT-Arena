import { cookies, headers, type UnsafeUnwrappedCookies, type UnsafeUnwrappedHeaders } from "next/headers";
import { createSupabaseServerClient, createSupabaseServiceClient, createSupabaseTokenClient } from "@nmt-arena/supabase";
import { getServerEnv } from "@/lib/env";
import { getBearerTokenFromHeader } from "@/lib/auth/bearer";

const noStoreFetch: typeof fetch = (input, init) => fetch(input, { ...init, cache: "no-store" });

/**
 * Per-request client acting as the caller (RLS applies). The mobile app sends
 * `Authorization: Bearer <access_token>`; the site uses the cookie session. Browsers never
 * attach an Authorization header on their own, so the bearer path is not CSRF-reachable.
 */
export function createServerSupabase() {
  const { supabaseUrl, supabaseAnonKey, supabaseAuthCookieName } = getServerEnv();
  const token = requestBearerToken();
  if (token) return createSupabaseTokenClient(supabaseUrl, supabaseAnonKey, token, noStoreFetch);

  const cookieStore = cookies() as unknown as UnsafeUnwrappedCookies;
  return createSupabaseServerClient(supabaseUrl, supabaseAnonKey, {
    get(name) {
      return cookieStore.get(name)?.value;
    },
    set(name, value, options) {
      cookieStore.set({ name, value, ...options });
    },
    remove(name, options) {
      cookieStore.set({ name, value: "", ...options });
    }
  }, supabaseAuthCookieName, noStoreFetch);
}

function requestBearerToken(): string | null {
  try {
    const headerStore = headers() as unknown as UnsafeUnwrappedHeaders;
    return getBearerTokenFromHeader(headerStore.get("authorization"));
  } catch {
    // Outside a request scope (build time, scripts): the cookie path handles it.
    return null;
  }
}

export function createServiceSupabase() {
  const { supabaseUrl, serviceRoleKey } = getServerEnv();
  return createSupabaseServiceClient(supabaseUrl, serviceRoleKey, noStoreFetch);
}

/** Anonymous client (public data only; respects RLS and column grants). */
export function createAnonSupabase() {
  const { supabaseUrl, supabaseAnonKey } = getServerEnv();
  return createSupabaseServiceClient(supabaseUrl, supabaseAnonKey, noStoreFetch);
}

export type ServiceClient = ReturnType<typeof createServiceSupabase>;
