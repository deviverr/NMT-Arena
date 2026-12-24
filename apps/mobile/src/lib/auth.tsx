import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import type { Session } from "@supabase/supabase-js";
import { TERMS_VERSION } from "@nmt-arena/shared";
import { flushUnsent, onUnsentSettled } from "@/trainer/unsent";
import { api } from "./api";
import { supabase } from "./supabase";
import { registerForPush, unregisterPush } from "./push";
import { purchasesLogIn, purchasesLogOut } from "./purchases";

/** /api/me (extension v2 contract + beta fields). */
export type Me = {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  total_xp: number;
  current_rank: string;
  current_streak: number;
  longest_streak: number;
  tests_completed: number;
  is_supporter: boolean;
  level: number;
  level_progress: { current: number; next: number; percent: number; toNext: number } | null;
  coin_balance: number;
  streak_freezes: number;
  active_sanction: { kind: string; expires_at: string | null } | null;
  is_banned: boolean;
  terms_version: string | null;
};

type AuthState = {
  ready: boolean;
  session: Session | null;
  me: Me | null;
  /** true when the profile still needs the current Terms + age consent (/welcome). */
  needsConsent: boolean;
  refreshMe: () => Promise<Me | null>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const userId = session?.user.id ?? null;
  const lastUser = useRef<string | null>(null);

  const refreshMe = useCallback(async () => {
    try {
      const next = await api<Me>("/api/me");
      setMe(next);
      return next;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    let alive = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      setSession(data.session);
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  // Per-user side effects: profile, push registration, RevenueCat identity.
  useEffect(() => {
    if (userId === lastUser.current) return;
    lastUser.current = userId;
    if (!userId) return;
    void (async () => {
      await api("/api/auth/ensure-profile", { method: "POST" }).catch(() => undefined);
      await refreshMe();
      void registerForPush();
      void purchasesLogIn(userId);
    })();
  }, [userId, refreshMe]);

  // Test results that couldn't be sent: retry on app start, sign-in and every return to the app.
  useEffect(() => {
    if (!userId) return;
    const unsubscribe = onUnsentSettled((_item, outcome) => {
      if (outcome.status === "sent") void refreshMe();
    });
    void flushUnsent(userId);
    const sub = AppState.addEventListener("change", (status) => {
      if (status === "active") void flushUnsent(userId);
    });
    return () => {
      unsubscribe();
      sub.remove();
    };
  }, [userId, refreshMe]);

  const signOut = useCallback(async () => {
    // Before the session goes away: both need the signed-in user. Other devices stay signed in.
    await unregisterPush().catch(() => undefined);
    await purchasesLogOut().catch(() => undefined);
    await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
    setMe(null);
  }, []);

  // A profile fetched for a previous account is never shown for the current one.
  const currentMe = me && me.id === userId ? me : null;
  const value = useMemo<AuthState>(
    () => ({
      ready,
      session,
      me: currentMe,
      needsConsent: Boolean(currentMe && currentMe.terms_version !== TERMS_VERSION),
      refreshMe,
      signOut
    }),
    [ready, session, currentMe, refreshMe, signOut]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth outside AuthProvider");
  return ctx;
}
