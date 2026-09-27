import { cookies, type UnsafeUnwrappedCookies } from "next/headers";
import { createSupabaseServerClient, createSupabaseServiceClient } from "@nmt-arena/supabase";
import { getServerEnv } from "@/lib/env";

const noStoreFetch: typeof fetch = (input, init) => fetch(input, { ...init, cache: "no-store" });

export function createServerSupabase() {
  const cookieStore = cookies() as unknown as UnsafeUnwrappedCookies;
  const { supabaseUrl, supabaseAnonKey, supabaseAuthCookieName } = getServerEnv();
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
