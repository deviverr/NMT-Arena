import type { ReactNode } from "react";
import Link from "next/link";
import { clsx } from "clsx";
import { ArrowRight, CircleCheck, ExternalLink, Info, Lightbulb, Landmark, TriangleAlert } from "lucide-react";

/**
 * Long-form typography for the resources hub, built only on the theme tokens from
 * globals.css (bg-card / text-fg / border-line / accent…) so light and dark both work.
 */
export const GUIDE_PROSE = [
  "text-fg/90 leading-relaxed",
  "[&_a]:font-semibold [&_a]:text-accent [&_a]:underline [&_a]:decoration-accent/40 [&_a]:underline-offset-2 hover:[&_a]:decoration-accent",
  "[&_h2]:scroll-mt-24 [&_h2]:text-2xl [&_h2]:font-black [&_h2]:text-fg sm:[&_h2]:text-[1.7rem]",
  "[&_h3]:mt-6 [&_h3]:text-lg [&_h3]:font-extrabold [&_h3]:text-fg",
  "[&_p]:mt-3",
  "[&_ul]:mt-3 [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5 marker:[&_ul]:text-accent",
  "[&_ol]:mt-3 [&_ol]:list-decimal [&_ol]:space-y-1.5 [&_ol]:pl-5 marker:[&_ol]:font-bold marker:[&_ol]:text-accent",
  "[&_b]:font-bold [&_b]:text-fg [&_strong]:font-bold [&_strong]:text-fg"
].join(" ");

const calloutStyles = {
  info: { box: "border-line-strong/60 bg-accent-soft/60", icon: Info, iconClass: "text-accent" },
  tip: { box: "border-line-strong/60 bg-accent-soft/60", icon: Lightbulb, iconClass: "text-accent" },
  warning: { box: "border-coin/30 bg-coin-soft", icon: TriangleAlert, iconClass: "text-coin" },
  official: { box: "border-line bg-inset", icon: Landmark, iconClass: "text-muted" }
} as const;

export function Callout({ type = "info", title, children }: { type?: keyof typeof calloutStyles; title?: ReactNode; children: ReactNode }) {
  const style = calloutStyles[type];
  const Icon = style.icon;
  return (
    <aside className={clsx("mt-5 flex gap-3 rounded-2xl border p-4", style.box)}>
      <Icon className={clsx("mt-0.5 size-5 shrink-0", style.iconClass)} aria-hidden />
      <div className="min-w-0 text-[0.95rem] [&>p:first-child]:mt-0 [&_p]:mt-2">
        {title ? <p className="font-black text-fg">{title}</p> : null}
        {children}
      </div>
    </aside>
  );
}

export function Checklist({ items, columns = 1 }: { items: ReactNode[]; columns?: 1 | 2 }) {
  return (
    <ul className={clsx("!mt-4 !list-none !space-y-0 !pl-0 grid gap-2", columns === 2 && "sm:grid-cols-2")}>
      {items.map((item, i) => (
        <li key={i} className="flex items-start gap-2.5 rounded-2xl border border-line bg-card px-3.5 py-2.5">
          <CircleCheck className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden />
          <span className="min-w-0">{item}</span>
        </li>
      ))}
    </ul>
  );
}

export function Steps({ steps }: { steps: { title: ReactNode; body: ReactNode }[] }) {
  return (
    <ol className="!mt-4 !list-none !space-y-3 !pl-0">
      {steps.map((step, i) => (
        <li key={i} className="flex gap-3">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent text-sm font-black text-white dark:text-canvas" aria-hidden>
            {i + 1}
          </span>
          <div className="min-w-0 pt-1 [&_p]:mt-1">
            <p className="!mt-0 font-extrabold text-fg">{step.title}</p>
            <div className="text-fg/85">{step.body}</div>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function KeyFacts({ facts, compact = false }: { facts: { value: ReactNode; label: ReactNode }[]; compact?: boolean }) {
  return (
    <dl className={clsx("mt-4 grid grid-cols-2 gap-2", !compact && "sm:grid-cols-4")}>
      {facts.map((fact, i) => (
        <div key={i} className="flex flex-col-reverse rounded-2xl border border-line bg-inset p-3">
          <dt className="mt-1 text-xs font-semibold leading-snug text-muted">{fact.label}</dt>
          <dd className="whitespace-nowrap text-2xl font-black text-accent">{fact.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Scrollable table with header row; cells accept rich content. */
export function DataTable({ head, rows, caption }: { head: ReactNode[]; rows: ReactNode[][]; caption?: ReactNode }) {
  return (
    <div className="mt-4 overflow-x-auto rounded-2xl border border-line">
      <table className="w-full min-w-[520px] border-collapse text-left text-sm">
        {caption ? <caption className="border-b border-line bg-inset px-3 py-2 text-left text-xs font-semibold text-muted">{caption}</caption> : null}
        <thead className="bg-inset">
          <tr>
            {head.map((h, i) => (
              <th key={i} scope="col" className="border-b border-line px-3 py-2.5 font-black text-fg">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={r} className="even:bg-inset/50">
              {row.map((cell, c) => (
                <td key={c} className={clsx("border-b border-line/70 px-3 py-2.5 align-top", c === 0 && "font-semibold text-fg")}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Internal promo for an NMT Arena feature. */
export function ArenaCta({ href, title, children, cta }: { href: string; title: ReactNode; children: ReactNode; cta: string }) {
  return (
    <div className="mt-5 flex flex-col gap-3 rounded-3xl border border-line-strong/60 bg-gradient-to-br from-accent-soft to-card p-5 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className="!mt-0 text-xs font-black uppercase tracking-wide text-accent">НМТ Арена</p>
        <p className="!mt-1 text-lg font-black text-fg">{title}</p>
        <div className="mt-1 text-sm text-muted [&_p]:mt-1">{children}</div>
      </div>
      <Link href={href} className="arena-button shrink-0 !no-underline !text-white">
        {cta}
        <ArrowRight className="size-4" aria-hidden />
      </Link>
    </div>
  );
}

export function ExtLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <ExternalLink className="ml-0.5 inline size-3.5 align-[-2px]" aria-hidden />
    </a>
  );
}

/** Visible FAQ list; pair with `faq` on GuideLayout to emit FAQPage JSON-LD from the same data. */
export function FaqList({ items }: { items: { q: string; a: ReactNode }[] }) {
  return (
    <div className="mt-4 space-y-2">
      {items.map((item) => (
        <details key={item.q} className="group rounded-2xl border border-line bg-card">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-4 py-3 font-extrabold text-fg [&::-webkit-details-marker]:hidden">
            {item.q}
            <span className="text-xl leading-none text-accent transition group-open:rotate-45" aria-hidden>
              +
            </span>
          </summary>
          <div className="px-4 pb-4 text-fg/85 [&>p:first-child]:mt-0">{item.a}</div>
        </details>
      ))}
    </div>
  );
}
