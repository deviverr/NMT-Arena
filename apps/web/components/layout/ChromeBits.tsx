"use client";

import Link from "next/link";
import { Coins, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";
import type { NavProfile } from "@/components/layout/NavProfileProvider";

export const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-arena-500 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas";

export function Logo({ compactLabel = false, className }: { compactLabel?: boolean; className?: string }) {
  return (
    <Link href="/" aria-label="НМТ Арена — головна" className={cn("flex min-h-11 min-w-0 items-center gap-2 rounded-2xl font-black text-accent-soft-fg", focusRing, className)}>
      <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-2xl bg-accent-soft ring-1 ring-line transition-transform hover:rotate-6">
        <img src="/favicon-96x96.png" alt="" width={36} height={36} className="size-9 object-contain" />
      </span>
      <span className={cn("min-w-0 truncate text-lg leading-none", compactLabel && "hidden min-[400px]:inline")}>НМТ Арена</span>
      <BetaBadge />
    </Link>
  );
}

export function BetaBadge({ className }: { className?: string }) {
  return (
    <span className={cn("shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-black uppercase leading-4 text-amber-800 dark:bg-amber-400/15 dark:text-amber-200", className)}>
      Бета
    </span>
  );
}

export function ThemeToggle({ className, withLabel = false }: { className?: string; withLabel?: boolean }) {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <button
      type="button"
      aria-label="Перемкнути тему"
      title="Перемкнути тему"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
      className={cn(
        "inline-flex min-h-11 min-w-11 items-center justify-center gap-3 rounded-2xl text-muted transition hover:bg-inset hover:text-fg",
        focusRing,
        className
      )}
    >
      <Sun className="hidden size-5 dark:block" aria-hidden />
      <Moon className="size-5 dark:hidden" aria-hidden />
      {withLabel && (
        <span className="font-bold">
          <span className="dark:hidden">Темна тема</span>
          <span className="hidden dark:inline">Світла тема</span>
        </span>
      )}
    </button>
  );
}

export function CoinPill({ profile, className }: { profile: NavProfile | null; className?: string }) {
  if (!profile) return <span className={cn("h-10 w-20 animate-pulse rounded-2xl bg-coin-soft", className)} aria-hidden />;
  return (
    <Link
      href="/shop"
      title="Гривеньки — до магазину"
      aria-label={`Баланс: ${profile.coin_balance.toLocaleString("uk-UA")} гривеньок`}
      className={cn(
        "inline-flex min-h-10 items-center gap-1.5 rounded-2xl bg-coin-soft px-3 font-black text-coin ring-1 ring-amber-200 transition hover:brightness-95 dark:ring-amber-400/20",
        focusRing,
        className
      )}
    >
      <Coins className="size-4" aria-hidden />
      <span className="tabular-nums">{profile.coin_balance.toLocaleString("uk-UA")}</span>
      <span aria-hidden>₴</span>
    </Link>
  );
}

export function Avatar({ profile, size = 36, className }: { profile: Pick<NavProfile, "avatar_url" | "username" | "display_name"> | null; size?: number; className?: string }) {
  const initials = (profile?.display_name || profile?.username || "?").slice(0, 2).toUpperCase();
  return (
    <span
      className={cn("grid shrink-0 place-items-center overflow-hidden rounded-xl bg-arena-500 font-black text-white", className)}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}
      aria-hidden
    >
      {profile?.avatar_url ? <img src={profile.avatar_url} alt="" className="size-full object-cover" /> : initials}
    </span>
  );
}
