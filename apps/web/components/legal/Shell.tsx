import type { ReactNode } from "react";
import { clsx } from "clsx";

const widths = { "3xl": "max-w-3xl", "4xl": "max-w-4xl", "5xl": "max-w-5xl" } as const;

/** Page container for the legal / help / support pages (beta visual style). */
export function PageShell({ width = "4xl", children }: { width?: keyof typeof widths; children: ReactNode }) {
  return <div className={clsx("mx-auto space-y-6 px-4 py-10 sm:px-6", widths[width])}>{children}</div>;
}

export function PageHeader({ title, description }: { title: ReactNode; description?: ReactNode }) {
  return (
    <header>
      <h1 className="text-3xl font-black text-arena-700 dark:text-arena-100 sm:text-4xl">{title}</h1>
      {description ? <p className="mt-3 max-w-3xl text-slate-600 dark:text-arena-100/80">{description}</p> : null}
    </header>
  );
}

/** Horizontal scroll wrapper so wide tables never overflow the page on phones. */
export function TableScroll({ children }: { children: ReactNode }) {
  return <div className="-mx-1 overflow-x-auto px-1">{children}</div>;
}
