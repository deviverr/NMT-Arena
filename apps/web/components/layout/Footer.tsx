import Link from "next/link";
import Image from "next/image";
import { BadgeCheck, BarChart3, BookOpen, CircleHelp, Github, Heart, Info, PackageOpen, PiggyBank, Scale, ShieldAlert, ShieldCheck, Trophy } from "lucide-react";
import { MONOBANK_JAR_URL } from "@/components/legal/meta";

// The "support the project" button always opens /support (Monobank jar, Ko-fi,
// LiqPay backpacks, optional crypto).

const footerLinks = [
  { href: "/install", label: "Розширення", icon: PackageOpen },
  { href: "/leaderboard", label: "Лідерборд", icon: Trophy },
  { href: "/stats", label: "Статистика", icon: BarChart3 },
  { href: "/badges", label: "Бейджі", icon: BadgeCheck },
  { href: "/resources", label: "Ресурси", icon: BookOpen },
  { href: "/faq", label: "Питання та відповіді", icon: CircleHelp },
  { href: "/fair-play", label: "Чесна гра", icon: ShieldAlert },
  { href: "/about", label: "Про проєкт і контакти", icon: Info },
  { href: "/terms", label: "Умови", icon: Scale },
  { href: "/privacy-policy", label: "Конфіденційність", icon: ShieldCheck }
];

export function Footer() {
  return (
    <footer className="mt-12 border-t border-arena-100 bg-white/85 py-4 dark:border-arena-900 dark:bg-surface-input/95">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 sm:px-6 lg:flex-row lg:items-center">
        <div className="flex w-full items-center justify-between gap-3 lg:contents">
          <Link href="/" className="inline-flex h-10 min-w-0 shrink-0 items-center gap-2 rounded-2xl text-sm font-black text-arena-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-arena-500 dark:text-arena-100 lg:order-1">
            <Image src="/favicon-96x96.png" alt="" width={28} height={28} className="size-7 object-contain" />
            <span className="truncate">© 2026 НМТ Арена</span>
          </Link>

          <div className="flex shrink-0 items-center gap-2 lg:order-3">
            <Link
              href="/support"
              aria-label="Підтримати"
              title="Підтримати"
              className="inline-flex size-10 items-center justify-center rounded-2xl bg-arena-500 text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-arena-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-arena-500 sm:w-fit sm:px-3"
            >
              <Heart aria-hidden className="size-4 fill-current" />
              <span className="hidden sm:ml-2 sm:inline text-sm font-bold">Підтримати</span>
            </Link>
            <a
              href={MONOBANK_JAR_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Банка Monobank"
              title="Банка Monobank"
              className="inline-flex size-10 items-center justify-center rounded-2xl bg-white text-arena-700 shadow-sm ring-1 ring-arena-100 transition hover:-translate-y-0.5 hover:bg-arena-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-arena-500 dark:bg-surface-card dark:text-arena-100 dark:ring-arena-800 dark:hover:bg-arena-900"
            >
              <PiggyBank aria-hidden className="size-4" />
            </a>
          </div>
        </div>

        <nav className="grid grid-cols-6 gap-1 rounded-2xl bg-arena-50/60 p-1 text-sm text-slate-600 dark:bg-surface-card/60 dark:text-arena-100 sm:grid-cols-11 lg:order-2 lg:flex lg:min-w-0 lg:flex-1 lg:flex-wrap lg:items-center lg:justify-center lg:bg-transparent lg:p-0">
          {footerLinks.map((link) => {
            const Icon = link.icon;
            return (
              <Link
                key={link.href}
                aria-label={link.label}
                title={link.label}
                className="group relative grid size-9 place-items-center rounded-xl transition hover:bg-arena-50 hover:text-arena-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-arena-500 dark:hover:bg-arena-900 dark:hover:text-arena-50"
                href={link.href}
              >
                <Icon className="size-[18px]" aria-hidden />
                <span className="pointer-events-none absolute bottom-full mb-2 hidden whitespace-nowrap rounded-xl bg-slate-950 px-2 py-1 text-xs font-bold text-white shadow-lg group-hover:block group-focus-visible:block dark:bg-white dark:text-slate-950">{link.label}</span>
              </Link>
            );
          })}
          <a
            aria-label="GitHub"
            title="GitHub"
            className="group relative grid size-9 place-items-center rounded-xl transition hover:bg-arena-50 hover:text-arena-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-arena-500 dark:hover:bg-arena-900 dark:hover:text-arena-50"
            href="https://github.com/deviverr/NMT-Arena"
            target="_blank"
            rel="noopener noreferrer"
          >
            <Github className="size-[18px]" aria-hidden />
            <span className="pointer-events-none absolute bottom-full mb-2 hidden whitespace-nowrap rounded-xl bg-slate-950 px-2 py-1 text-xs font-bold text-white shadow-lg group-hover:block group-focus-visible:block dark:bg-white dark:text-slate-950">GitHub</span>
          </a>
        </nav>
      </div>
    </footer>
  );
}
