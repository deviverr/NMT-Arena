"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, MoreHorizontal, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { cn } from "@/lib/utils";
import { isActivePath, moreNav, primaryNav, type NavItem } from "@/components/layout/nav-config";
import { BetaBadge, focusRing } from "@/components/layout/ChromeBits";

const SIDEBAR_KEY = "nmt-sidebar";

function SidebarLink({ item, active }: { item: NavItem; active: boolean }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      title={item.label}
      className={cn(
        "group flex min-h-11 items-center gap-3 rounded-2xl px-3 font-bold transition sb-collapsed:justify-center sb-collapsed:px-0",
        focusRing,
        active ? "bg-accent-soft text-accent-soft-fg" : "text-muted hover:bg-inset hover:text-fg"
      )}
    >
      <Icon className={cn("size-5 shrink-0", active && "text-accent")} aria-hidden strokeWidth={active ? 2.5 : 2} />
      <span className="truncate sb-collapsed:sr-only">{item.label}</span>
    </Link>
  );
}

// Desktop (lg+) app sidebar for signed-in users. Collapsed state lives on
// html[data-sidebar] (restored before paint from localStorage) so there is no layout jump.
export function Sidebar() {
  const pathname = usePathname();
  const moreActive = moreNav.some((item) => isActivePath(pathname, item.href));
  const [moreOpen, setMoreOpen] = useState(moreActive);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    setCollapsed(document.documentElement.dataset.sidebar === "collapsed");
  }, []);

  useEffect(() => {
    if (moreActive) setMoreOpen(true);
  }, [moreActive]);

  function toggleCollapsed() {
    const next = !collapsed;
    setCollapsed(next);
    const root = document.documentElement;
    if (next) root.dataset.sidebar = "collapsed";
    else delete root.dataset.sidebar;
    try {
      window.localStorage.setItem(SIDEBAR_KEY, next ? "collapsed" : "expanded");
    } catch {
      /* storage unavailable */
    }
  }

  return (
    <aside
      aria-label="Основна навігація"
      className="auth-only fixed inset-y-0 left-0 z-40 hidden w-[var(--sidebar-w)] flex-col border-r border-line bg-card transition-[width] duration-200 lg:flex"
    >
      <div className="flex h-16 shrink-0 items-center gap-2 px-3 sb-collapsed:justify-center sb-collapsed:px-0">
        <Link href="/" aria-label="НМТ Арена — головна" className={cn("flex min-h-11 min-w-0 items-center gap-2 rounded-2xl font-black text-accent-soft-fg", focusRing)}>
          <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-2xl bg-accent-soft ring-1 ring-line">
            <img src="/favicon-96x96.png" alt="" width={36} height={36} className="size-9 object-contain" />
          </span>
          <span className="truncate text-lg sb-collapsed:hidden">НМТ Арена</span>
        </Link>
        <BetaBadge className="sb-collapsed:hidden" />
      </div>

      <nav className="flex-1 overflow-y-auto px-3 pb-3 sb-collapsed:px-2">
        <ul className="grid gap-1">
          {primaryNav.map((item) => (
            <li key={item.href}>
              <SidebarLink item={item} active={isActivePath(pathname, item.href)} />
            </li>
          ))}
        </ul>

        <div className="mt-3 border-t border-line pt-3">
          <button
            type="button"
            aria-expanded={moreOpen}
            aria-controls="sidebar-more"
            title="Ще"
            onClick={() => setMoreOpen((v) => !v)}
            className={cn(
              "flex min-h-11 w-full items-center gap-3 rounded-2xl px-3 font-bold text-muted transition hover:bg-inset hover:text-fg sb-collapsed:justify-center sb-collapsed:px-0",
              focusRing,
              moreActive && !moreOpen && "text-accent"
            )}
          >
            <MoreHorizontal className="size-5 shrink-0" aria-hidden />
            <span className="flex-1 text-left sb-collapsed:sr-only">Ще</span>
            <ChevronDown className={cn("size-4 transition-transform sb-collapsed:hidden", moreOpen && "rotate-180")} aria-hidden />
          </button>
          {moreOpen && (
            <ul id="sidebar-more" className="mt-1 grid gap-1">
              {moreNav.map((item) => (
                <li key={item.href}>
                  <SidebarLink item={item} active={isActivePath(pathname, item.href)} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </nav>

      <div className="shrink-0 border-t border-line p-3 sb-collapsed:px-2">
        <button
          type="button"
          onClick={toggleCollapsed}
          aria-label={collapsed ? "Розгорнути панель" : "Згорнути панель"}
          title={collapsed ? "Розгорнути панель" : "Згорнути панель"}
          className={cn("flex min-h-11 w-full items-center gap-3 rounded-2xl px-3 text-sm font-bold text-subtle transition hover:bg-inset hover:text-fg sb-collapsed:justify-center sb-collapsed:px-0", focusRing)}
        >
          <PanelLeftOpen className="hidden size-5 sb-collapsed:block" aria-hidden />
          <PanelLeftClose className="size-5 sb-collapsed:hidden" aria-hidden />
          <span className="sb-collapsed:hidden">Згорнути</span>
        </button>
      </div>
    </aside>
  );
}
