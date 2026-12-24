"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createBrowserSupabase } from "@/lib/supabase/client";
import { getPublicEnv } from "@/lib/env";

export type NavProfile = {
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  total_xp: number;
  current_rank: string;
  coin_balance: number;
  current_streak: number;
  is_admin?: boolean;
};

type LiveSummary = { profile?: NavProfile | null };

type NavState = {
  authReady: boolean;
  isLoggedIn: boolean;
  profile: NavProfile | null;
  profileHref: string;
  logout: () => Promise<void>;
};

const guestProfile: NavProfile = {
  username: "profile",
  display_name: "Профіль",
  avatar_url: null,
  total_xp: 0,
  current_rank: "Школяр",
  coin_balance: 0,
  current_streak: 0
};

const NavContext = createContext<NavState>({
  authReady: false,
  isLoggedIn: false,
  profile: null,
  profileHref: "/profile/me",
  logout: async () => {}
});

export function useNav() {
  return useContext(NavContext);
}

function setAuthFlag(loggedIn: boolean) {
  const root = document.documentElement;
  if (loggedIn) root.dataset.auth = "1";
  else delete root.dataset.auth;
}

// Auth-aware profile for the app chrome: loads the signed-in user's own row, keeps it fresh
// (Realtime when available, plus polling / focus / "nmt-arena:summary-refresh" events).
export function NavProfileProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<NavProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    const supabase = createBrowserSupabase();
    let active = true;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    function teardownChannel() {
      if (channel) {
        supabase.removeChannel(channel);
        channel = null;
      }
    }

    async function loadProfile(id: string | undefined) {
      try {
        if (active) setUserId(id ?? null);
        if (!id) {
          teardownChannel();
          if (active) setProfile(null);
          return;
        }
        const { data } = await supabase.rpc("get_my_profile").maybeSingle();
        if (!data) {
          try {
            const res = await fetch("/api/auth/init-profile", { method: "POST" });
            const json = res.ok ? ((await res.json()) as { profile?: NavProfile }) : {};
            if (active) setProfile(json.profile ?? guestProfile);
          } catch {
            if (active) setProfile(guestProfile);
          }
        } else if (active) {
          setProfile(data as NavProfile);
        }

        if (!channel && getPublicEnv().realtimeEnabled) {
          try {
            channel = supabase
              .channel(`nav-profile-${id}`)
              .on("postgres_changes", { event: "UPDATE", schema: "public", table: "profiles", filter: `id=eq.${id}` }, (payload) => {
                if (active) setProfile((p) => (p ? { ...p, ...(payload.new as Partial<NavProfile>) } : p));
              })
              .subscribe();
          } catch {
            /* no Realtime service */
          }
        }
      } catch {
        if (active) setProfile(id ? guestProfile : null);
      } finally {
        if (active) setAuthReady(true);
      }
    }

    supabase.auth
      .getUser()
      .then(({ data }) => loadProfile(data.user?.id))
      .catch(() => {
        if (active) setAuthReady(true);
      });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      void loadProfile(session?.user?.id);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
      teardownChannel();
    };
  }, []);

  useEffect(() => {
    if (authReady) setAuthFlag(Boolean(userId));
  }, [authReady, userId]);

  useEffect(() => {
    if (!authReady || !userId) return;
    let active = true;
    async function refresh() {
      try {
        const res = await fetch("/api/live-summary", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as LiveSummary;
        if (active && data.profile) setProfile((p) => ({ ...(p ?? guestProfile), ...data.profile! }));
      } catch {
        /* initial load + Realtime keep the chrome usable */
      }
    }
    void refresh();
    const interval = window.setInterval(refresh, 15_000);
    const onFocus = () => void refresh();
    const onVisibility = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    window.addEventListener("focus", onFocus);
    window.addEventListener("nmt-arena:summary-refresh", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("nmt-arena:summary-refresh", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [authReady, userId]);

  const logout = useCallback(async () => {
    const supabase = createBrowserSupabase();
    await supabase.auth.signOut({ scope: "local" }); // keeps the phone and the extension signed in
    setUserId(null);
    setProfile(null);
    setAuthFlag(false);
    router.push("/");
    router.refresh();
  }, [router]);

  const value = useMemo<NavState>(() => {
    const isLoggedIn = authReady && Boolean(userId);
    const username = profile?.username;
    return {
      authReady,
      isLoggedIn,
      profile: isLoggedIn ? profile ?? guestProfile : null,
      profileHref: username && username !== "profile" ? `/profile/${encodeURIComponent(username)}` : "/profile/edit",
      logout
    };
  }, [authReady, userId, profile, logout]);

  return <NavContext.Provider value={value}>{children}</NavContext.Provider>;
}
