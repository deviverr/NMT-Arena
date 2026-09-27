import type { ReactNode } from "react";
import { LEGAL_UPDATED, TERMS_VERSION } from "@/components/legal/meta";
import { LEGAL_PROSE } from "@/components/legal/prose";

export type LegalSection = { id: string; title: string; body: ReactNode };

/** Long-form document layout with a table of contents (terms, privacy). */
export function LegalDoc({ title, intro, sections, showVersion = true }: { title: string; intro?: ReactNode; sections: LegalSection[]; showVersion?: boolean }) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <header className="arena-card">
        <h1 className="text-3xl font-black text-arena-700 dark:text-arena-100 sm:text-4xl">{title}</h1>
        {showVersion && (
          <p className="mt-2 text-sm font-semibold text-slate-500 dark:text-arena-100/60">
            Редакція від {LEGAL_UPDATED} · версія {TERMS_VERSION}
          </p>
        )}
        {intro ? <div className={`${LEGAL_PROSE} mt-2`}>{intro}</div> : null}
      </header>
      <div className="mt-6 grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
        <nav aria-label="Зміст" className="lg:sticky lg:top-24 lg:self-start">
          <details className="arena-card p-4 lg:hidden">
            <summary className="cursor-pointer font-black">Зміст</summary>
            <Toc sections={sections} />
          </details>
          <div className="hidden rounded-3xl border border-arena-100 p-4 dark:border-arena-900 lg:block">
            <p className="font-black">Зміст</p>
            <Toc sections={sections} />
          </div>
        </nav>
        <article className={`arena-card ${LEGAL_PROSE} min-w-0 space-y-8`}>
          {sections.map((s, i) => (
            <section key={s.id} id={s.id} className="scroll-mt-24">
              <h2>
                {i + 1}. {s.title}
              </h2>
              {s.body}
            </section>
          ))}
        </article>
      </div>
    </div>
  );
}

function Toc({ sections }: { sections: LegalSection[] }) {
  return (
    <ol className="mt-2 space-y-1 text-sm">
      {sections.map((s, i) => (
        <li key={s.id}>
          <a href={`#${s.id}`} className="block rounded-lg py-0.5 text-slate-600 hover:text-arena-700 dark:text-arena-100/80 dark:hover:text-arena-50">
            {i + 1}. {s.title}
          </a>
        </li>
      ))}
    </ol>
  );
}
