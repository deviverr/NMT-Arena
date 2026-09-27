"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CircleHelp, Flame, Heart, LogIn, LogOut, Settings, ShieldCheck, User as UserIcon, UserPlus } from "lucide-react";
import { getLevel } from "@nmt-arena/shared";
import { cn } from "@/lib/utils";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { useNav } from "@/components/layout/NavProfileProvider";
import { guestNav, isActivePath, sheetNav, tabNav } from "@/components/layout/nav-config";
import { Avatar, ThemeToggle, focusRing } from "@/components/layout/ChromeBits";

const tile = cn(
  "flex min-h-[4.5rem] flex-col items-center justify-center gap-1.5 rounded-2xl bg-inset px-1 text-center text-xs font-bold text-fg transition active:scale-[0.97] hover:bg-accent-soft",
  focusRing
);

// Kahoot-style fixed bottom tab bar (below lg) for signed-in users.
export function BottomTabBar() {
  const pathname = usePathname();
  const { profile } = useNav();
  const [sheetOpen, setSheetOpen] = useState(false);
  const sheetActive = sheetNav.some((item) => isActivePath(pathname, item.href)) || pathname.startsWith("/profile") || pathname.startsWith("/settings");

  useEffect(() => setSheetOpen(false), [pathname]);

  return (
    <>
      <nav
        aria-label="Нижня навігація"
        className="auth-only fixed inset-x-0 bottom-0 z-40 border-t border-line bg-card/95 pb-safe backdrop-blur-md lg:hidden"
      >
        <ul className="mx-auto grid h-16 max-w-lg grid-cols-5">
          {tabNav.map((item) => {
            const active = isActivePath(pathname, item.href);
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn("flex h-full flex-col items-center justify-center gap-1 text-[11px] font-bold transition", focusRing, active ? "text-accent" : "text-subtle")}
                >
                  <span className={cn("grid h-7 w-12 place-items-center rounded-full transition", active && "bg-accent-soft")}>
                    <Icon className="size-5" aria-hidden strokeWidth={active ? 2.5 : 2} />
                  </span>
                  {item.label}
                </Link>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              aria-haspopup="dialog"
              aria-expanded={sheetOpen}
              onClick={() => setSheetOpen(true)}
              className={cn("flex h-full w-full flex-col items-center justify-center gap-1 text-[11px] font-bold transition", focusRing, sheetActive ? "text-accent" : "text-subtle")}
            >
              <span className={cn("grid h-7 w-12 place-items-center rounded-full", sheetActive && "bg-accent-soft")}>
                <Avatar profile={profile} size={24} className="rounded-full" />
              </span>
              Ще
            </button>
          </li>
        </ul>
      </nav>
      <MoreSheet open={sheetOpen} onClose={() => setSheetOpen(false)} />
    </>
  );
}

function MoreSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { profile, profileHref, logout } = useNav();
  const pathname = usePathname();
  return (
    <BottomSheet open={open} onClose={onClose} title="Ще" variant="always-sheet">
      {profile && (
        <Link href={profileHref} onClick={onClose} className={cn("flex items-center gap-3 rounded-2xl bg-inset p-3", focusRing)}>
          <Avatar profile={profile} size={48} />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-black">{profile.display_name ?? profile.username}</span>
            <span className="block truncate text-sm text-subtle">
              Рівень {getLevel(profile.total_xp)} · {profile.total_xp.toLocaleString("uk-UA")} XP
            </span>
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-orange-100 px-2 py-1 text-xs font-black text-orange-700 dark:bg-orange-400/15 dark:text-orange-200">
            <Flame className="size-3.5" aria-hidden />
            {profile.current_streak}
          </span>
        </Link>
      )}
      <ul className="mt-3 grid grid-cols-3 gap-2 min-[400px]:grid-cols-4">
        {sheetNav.map((item) => {
          const Icon = item.icon;
          const active = isActivePath(pathname, item.href);
          return (
            <li key={item.href}>
              <Link href={item.href} onClick={onClose} aria-current={active ? "page" : undefined} className={cn(tile, active && "bg-accent-soft text-accent-soft-fg")}>
                <Icon className="size-6 text-accent" aria-hidden />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="mt-3 grid gap-1 border-t border-line pt-3">
        <Link href={profileHref} onClick={onClose} className={cn("flex min-h-12 items-center gap-3 rounded-2xl px-3 font-bold hover:bg-inset", focusRing)}>
          <UserIcon className="size-5 text-subtle" aria-hidden />Профіль
        </Link>
        <Link href="/settings" onClick={onClose} className={cn("flex min-h-12 items-center gap-3 rounded-2xl px-3 font-bold hover:bg-inset", focusRing)}>
          <Settings className="size-5 text-subtle" aria-hidden />Налаштування
        </Link>
        {profile?.is_admin && (
          <Link href="/admin" onClick={onClose} className={cn("flex min-h-12 items-center gap-3 rounded-2xl px-3 font-bold hover:bg-inset", focusRing)}>
            <ShieldCheck className="size-5 text-subtle" aria-hidden />Адмін
          </Link>
        )}
        <ThemeToggle withLabel className="min-h-12 justify-start px-3 text-fg" />
        <button
          type="button"
          onClick={() => {
            onClose();
            void logout();
          }}
          className={cn("flex min-h-12 items-center gap-3 rounded-2xl px-3 font-bold text-danger hover:bg-danger-soft", focusRing)}
        >
          <LogOut className="size-5" aria-hidden />Вийти
        </button>
      </div>
    </BottomSheet>
  );
}

// Logged-out mobile menu: a few public sections + auth actions.
export function GuestSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const items = [...guestNav, { href: "/faq", label: "FAQ", icon: CircleHelp }, { href: "/support", label: "Підтримати", icon: Heart }];
  return (
    <BottomSheet open={open} onClose={onClose} title="Меню" variant="always-sheet">
      <ul className="grid grid-cols-2 gap-2">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <li key={item.href}>
              <Link href={item.href} onClick={onClose} className={tile}>
                <Icon className="size-6 text-accent" aria-hidden />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Link href="/login" onClick={onClose} className="arena-button-secondary px-3"><LogIn className="size-5" aria-hidden />Увійти</Link>
        <Link href="/login?mode=signup" onClick={onClose} className="arena-button px-3"><UserPlus className="size-5" aria-hidden />Реєстрація</Link>
      </div>
      <ThemeToggle withLabel className="mt-3 min-h-12 w-full justify-start px-3 text-fg" />
    </BottomSheet>
  );
}
