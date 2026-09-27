"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import { cn } from "@/lib/utils";
import { NavProfileProvider, useNav } from "@/components/layout/NavProfileProvider";
import { Sidebar } from "@/components/layout/Sidebar";
import { BottomTabBar, GuestSheet } from "@/components/layout/MobileNav";
import { AvatarMenu } from "@/components/layout/AvatarMenu";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { CoinPill, Logo, ThemeToggle, focusRing } from "@/components/layout/ChromeBits";
import { guestNav, isActivePath } from "@/components/layout/nav-config";

function TopBar() {
  const { profile } = useNav();
  const pathname = usePathname();
  const [guestOpen, setGuestOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-canvas/90 pt-safe backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:px-6">
        {/* Logo: always for guests; for members only below lg (the sidebar has it on desktop). */}
        <Logo compactLabel className="lg:authed:hidden" />
        <div className="hidden flex-1 lg:authed:block" />

        {/* Signed-in actions */}
        <div className="auth-only flex shrink-0 items-center gap-1.5 sm:gap-2">
          <CoinPill profile={profile} />
          <NotificationBell />
          <ThemeToggle className="hidden lg:inline-flex" />
          <AvatarMenu />
        </div>

        {/* Guest actions */}
        <div className="guest-only flex shrink-0 items-center gap-1 sm:gap-2">
          <nav aria-label="Основні розділи" className="mr-1 hidden items-center gap-1 md:flex">
            {guestNav.map((item) => {
              const active = isActivePath(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn("inline-flex min-h-11 items-center rounded-2xl px-3 font-bold transition", focusRing, active ? "bg-accent-soft text-accent-soft-fg" : "text-muted hover:bg-inset hover:text-fg")}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <ThemeToggle className="hidden sm:inline-flex" />
          <Link href="/login" className={cn("inline-flex min-h-11 items-center rounded-2xl px-3 font-black text-accent-soft-fg transition hover:bg-inset sm:px-4", focusRing)}>
            Увійти
          </Link>
          <Link href="/login?mode=signup" className={cn("hidden min-h-11 items-center rounded-2xl bg-arena-500 px-4 font-black text-white transition hover:bg-arena-600 sm:inline-flex", focusRing)}>
            Зареєструватися
          </Link>
          <button
            type="button"
            aria-label="Меню"
            aria-haspopup="dialog"
            aria-expanded={guestOpen}
            onClick={() => setGuestOpen(true)}
            className={cn("grid size-11 place-items-center rounded-2xl text-muted transition hover:bg-inset md:hidden", focusRing)}
          >
            <Menu className="size-5" aria-hidden />
          </button>
        </div>
      </div>
      <GuestSheet open={guestOpen} onClose={() => setGuestOpen(false)} />
    </header>
  );
}

// App chrome: desktop sidebar + top bar for members, bottom tab bar on phones/tablets,
// simplified header for guests. Content column is offset by the sidebar width.
export function AppShell({ children, footer }: { children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <NavProfileProvider>
      <a
        href="#main"
        className="sr-only z-[70] rounded-2xl bg-arena-500 px-4 py-3 font-bold text-white focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Перейти до вмісту
      </a>
      <Sidebar />
      <div className="flex min-h-screen min-w-0 flex-col transition-[padding] duration-200 lg:authed:pl-[var(--sidebar-w)]">
        <TopBar />
        <main id="main" className="min-w-0 flex-1">
          {children}
        </main>
        {footer}
        <div className="auth-only h-[calc(var(--bottombar-h)+env(safe-area-inset-bottom))] shrink-0 lg:hidden" aria-hidden />
      </div>
      <BottomTabBar />
    </NavProfileProvider>
  );
}
