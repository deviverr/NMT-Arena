"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Backpack, ChevronDown, Flame, LogOut, Settings, ShieldCheck, User as UserIcon } from "lucide-react";
import { getLevel, levelProgress } from "@nmt-arena/shared";
import { cn } from "@/lib/utils";
import { useNav } from "@/components/layout/NavProfileProvider";
import { Avatar, focusRing } from "@/components/layout/ChromeBits";

export function AvatarMenu() {
  const { profile, profileHref, logout } = useNav();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!profile) return <span className="size-11 animate-pulse rounded-2xl bg-inset" aria-hidden />;

  const level = getLevel(profile.total_xp);
  const progress = levelProgress(profile.total_xp);
  const item = cn("flex min-h-11 items-center gap-3 rounded-xl px-3 font-bold text-fg transition hover:bg-inset", focusRing);

  return (
    <div className="relative" ref={ref}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Меню профілю"
        onClick={() => setOpen((v) => !v)}
        className={cn("flex min-h-11 items-center gap-2 rounded-2xl p-1 pr-2 transition hover:bg-inset", focusRing)}
      >
        <Avatar profile={profile} size={36} />
        <span className="hidden text-left leading-tight xl:block">
          <span className="block max-w-[9rem] truncate text-sm font-black">{profile.display_name ?? profile.username}</span>
          <span className="block text-xs font-bold text-subtle tabular-nums">Рівень {level}</span>
        </span>
        <ChevronDown className={cn("hidden size-4 text-subtle transition-transform sm:block", open && "rotate-180")} aria-hidden />
      </button>
      {open && (
        <div
          role="menu"
          aria-label="Профіль"
          className="animate-pop fixed inset-x-3 top-[4.25rem] z-50 rounded-3xl border border-line bg-elevated p-3 text-fg shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-72"
        >
          <div className="flex items-center gap-3 px-1">
            <Avatar profile={profile} size={44} />
            <div className="min-w-0">
              <p className="truncate font-black">{profile.display_name ?? profile.username}</p>
              <p className="truncate text-sm text-subtle">@{profile.username} · {profile.current_rank}</p>
            </div>
          </div>
          <div className="mt-3 rounded-2xl bg-inset p-3">
            <div className="flex items-center justify-between text-xs font-bold">
              <span>Рівень {level}</span>
              <span className="text-subtle">{progress.toNext.toLocaleString("uk-UA")} XP до наступного</span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-accent-soft">
              <div className="h-full rounded-full bg-gradient-to-r from-arena-500 to-amber-400" style={{ width: `${progress.percent}%` }} />
            </div>
            <div className="mt-2 flex items-center gap-3 text-xs font-bold text-muted">
              <span className="tabular-nums">{profile.total_xp.toLocaleString("uk-UA")} XP</span>
              <span className="inline-flex items-center gap-1 text-orange-600 dark:text-orange-300"><Flame className="size-3.5" aria-hidden />{profile.current_streak} дн.</span>
            </div>
          </div>
          <div className="mt-2 grid gap-0.5">
            <Link role="menuitem" href={profileHref} className={item}><UserIcon className="size-5 text-subtle" aria-hidden />Профіль</Link>
            <Link role="menuitem" href="/inventory" className={item}><Backpack className="size-5 text-subtle" aria-hidden />Інвентар</Link>
            <Link role="menuitem" href="/settings" className={item}><Settings className="size-5 text-subtle" aria-hidden />Налаштування</Link>
            {profile.is_admin && (
              <Link role="menuitem" href="/admin" className={item}><ShieldCheck className="size-5 text-subtle" aria-hidden />Адмін</Link>
            )}
            <button role="menuitem" type="button" onClick={() => void logout()} className={cn(item, "text-danger hover:bg-danger-soft")}>
              <LogOut className="size-5" aria-hidden />Вийти
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
