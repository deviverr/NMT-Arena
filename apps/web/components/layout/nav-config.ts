import {
  Backpack,
  BadgeCheck,
  BarChart3,
  BookOpen,
  CircleHelp,
  Flame,
  Heart,
  Home,
  PackageOpen,
  Shield,
  Store,
  Swords,
  Trophy,
  UserPlus,
  Users,
  type LucideIcon
} from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon };

/** Main sidebar sections (desktop), in display order. */
export const primaryNav: NavItem[] = [
  { href: "/", label: "Головна", icon: Home },
  { href: "/leaderboard", label: "Рейтинг", icon: Trophy },
  { href: "/challenges", label: "Виклики", icon: Shield },
  { href: "/duels", label: "Дуелі", icon: Swords },
  { href: "/seasons", label: "Сезони", icon: Flame },
  { href: "/shop", label: "Магазин", icon: Store },
  { href: "/groups", label: "Групи", icon: Users },
  { href: "/friends", label: "Друзі", icon: UserPlus },
  { href: "/resources", label: "Ресурси", icon: BookOpen }
];

/** Collapsible "Ще" group. */
export const moreNav: NavItem[] = [
  { href: "/badges", label: "Бейджі", icon: BadgeCheck },
  { href: "/stats", label: "Статистика", icon: BarChart3 },
  { href: "/inventory", label: "Інвентар", icon: Backpack },
  { href: "/install", label: "Розширення", icon: PackageOpen },
  { href: "/support", label: "Підтримати", icon: Heart },
  { href: "/faq", label: "FAQ", icon: CircleHelp }
];

/** Mobile bottom tab bar (the 5th slot is the "Ще" sheet). */
export const tabNav: NavItem[] = [
  { href: "/", label: "Головна", icon: Home },
  { href: "/leaderboard", label: "Рейтинг", icon: Trophy },
  { href: "/challenges", label: "Виклики", icon: Shield },
  { href: "/shop", label: "Магазин", icon: Store }
];

/** Everything not in the tab bar, shown in the mobile "Ще" sheet. */
export const sheetNav: NavItem[] = [
  { href: "/duels", label: "Дуелі", icon: Swords },
  { href: "/seasons", label: "Сезони", icon: Flame },
  { href: "/groups", label: "Групи", icon: Users },
  { href: "/friends", label: "Друзі", icon: UserPlus },
  { href: "/resources", label: "Ресурси", icon: BookOpen },
  ...moreNav
];

/** Logged-out header links. */
export const guestNav: NavItem[] = [
  { href: "/leaderboard", label: "Рейтинг", icon: Trophy },
  { href: "/resources", label: "Ресурси", icon: BookOpen }
];

export function isActivePath(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

// Pre-paint boot script: guesses auth from the Supabase auth cookie and restores the
// sidebar state, so the server-rendered chrome shows the right variant without a flash.
export const shellBootScript =
  'try{var d=document.documentElement;if(/(?:^|;\\s*)sb-[^=]*-auth-token(?:\\.0)?=/.test(document.cookie))d.dataset.auth="1";if(localStorage.getItem("nmt-sidebar")==="collapsed")d.dataset.sidebar="collapsed"}catch(e){}';
