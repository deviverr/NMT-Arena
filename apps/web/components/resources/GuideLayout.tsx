import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, ChevronRight, Clock, ExternalLink, RefreshCw } from "lucide-react";
import { GUIDES, RESOURCES_UPDATED, RESOURCES_UPDATED_ISO, SITE, getGuide, type Guide } from "@/components/resources/guides";
import { PageSpot } from "@/components/spots/PageSpot";
import { SOURCES, type SourceKey } from "@/components/resources/sources";
import { GUIDE_PROSE } from "@/components/resources/ui";

export type GuideSection = { id: string; title: string; body: ReactNode };
export type GuideFaq = { q: string; /** Plain-text answer for FAQPage JSON-LD. */ text: string };

export function guideMetadata(slug: string): Metadata {
  const guide = getGuide(slug);
  const path = `/resources/${guide.slug}`;
  return {
    title: guide.title,
    description: guide.description,
    alternates: { canonical: path },
    openGraph: { type: "article", title: guide.title, description: guide.description, url: `${SITE}${path}`, siteName: "НМТ Арена", locale: "uk_UA", images: ["/share.png"] }
  };
}

function jsonLd(guide: Guide, faq?: GuideFaq[]) {
  const url = `${SITE}/resources/${guide.slug}`;
  const graph: Record<string, unknown>[] = [
    {
      "@type": "Article",
      headline: guide.title,
      description: guide.description,
      inLanguage: "uk",
      url,
      mainEntityOfPage: url,
      dateModified: guide.updated?.iso ?? RESOURCES_UPDATED_ISO,
      author: { "@type": "Organization", name: "НМТ Арена", url: SITE },
      publisher: { "@type": "Organization", name: "НМТ Арена", url: SITE, logo: { "@type": "ImageObject", url: `${SITE}/favicon-96x96.png` } }
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "НМТ Арена", item: SITE },
        { "@type": "ListItem", position: 2, name: "Ресурси", item: `${SITE}/resources` },
        { "@type": "ListItem", position: 3, name: guide.short, item: url }
      ]
    }
  ];
  if (faq?.length) {
    graph.push({
      "@type": "FAQPage",
      mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.text } }))
    });
  }
  return JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c");
}

export function Disclaimer() {
  return (
    <p className="rounded-2xl border border-line bg-inset p-4 text-sm text-muted">
      <b className="text-fg">НМТ Арена не пов’язана з УЦОЯО чи МОН.</b> Ми збираємо інформацію з відкритих джерел і вказуємо їх під кожною сторінкою. Офіційна та найактуальніша інформація — на{" "}
      <a href="https://testportal.gov.ua/" target="_blank" rel="noopener noreferrer" className="font-semibold text-accent underline underline-offset-2">
        testportal.gov.ua
      </a>
      . Помітив неточність? Напиши на{" "}
      <a href="mailto:support@nmt-arena.fun" className="font-semibold text-accent underline underline-offset-2">
        support@nmt-arena.fun
      </a>
      .
    </p>
  );
}

function Toc({ sections }: { sections: GuideSection[] }) {
  return (
    <ol className="mt-2 space-y-0.5 text-sm">
      {sections.map((s) => (
        <li key={s.id}>
          <a href={`#${s.id}`} className="block rounded-lg px-2 py-1 text-muted transition hover:bg-accent-soft hover:text-accent-soft-fg">
            {s.title}
          </a>
        </li>
      ))}
    </ol>
  );
}

export function GuideLayout({
  slug,
  lead,
  sections,
  sources,
  faq,
  children
}: {
  slug: string;
  lead: ReactNode;
  sections: GuideSection[];
  sources: SourceKey[];
  faq?: GuideFaq[];
  /** Optional block rendered between the header and the article (e.g. a status banner). */
  children?: ReactNode;
}) {
  const guide = getGuide(slug);
  const Icon = guide.icon;
  const index = GUIDES.findIndex((g) => g.slug === slug);
  const prev = index > 0 ? GUIDES[index - 1] : null;
  const next = index < GUIDES.length - 1 ? GUIDES[index + 1] : null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(guide, faq) }} />

      <nav aria-label="Навігаційний ланцюжок" className="flex flex-wrap items-center gap-1 text-sm text-muted">
        <Link href="/resources" className="font-semibold hover:text-accent">
          Ресурси
        </Link>
        <ChevronRight className="size-4" aria-hidden />
        <span className="text-fg">{guide.short}</span>
      </nav>

      <header className="mt-3 rounded-3xl border border-line bg-gradient-to-br from-accent-soft via-card to-card p-5 sm:p-8">
        <div className="flex items-start gap-4">
          <span className="hidden size-14 shrink-0 place-items-center rounded-2xl bg-accent text-white dark:text-canvas sm:grid">
            <Icon className="size-7" aria-hidden />
          </span>
          <div className="min-w-0">
            <h1 className="text-3xl font-black leading-tight text-fg sm:text-4xl">{guide.title}</h1>
            <div className="mt-3 max-w-3xl text-lg text-muted">{lead}</div>
            <p className="mt-4 flex flex-wrap gap-2 text-xs font-bold">
              <span className="arena-chip">
                <RefreshCw className="size-3" aria-hidden />
                Оновлено: {guide.updated?.date ?? RESOURCES_UPDATED}
              </span>
              <span className="arena-chip">
                <Clock className="size-3" aria-hidden />
                {guide.minutes} хв читання
              </span>
            </p>
          </div>
        </div>
      </header>

      {children ? <div className="mt-6">{children}</div> : null}

      <div className="mt-6 grid gap-6 lg:grid-cols-[230px_minmax(0,1fr)]">
        <nav aria-label="Зміст сторінки" className="lg:sticky lg:top-24 lg:self-start">
          <details className="rounded-2xl border border-line bg-card p-4 lg:hidden">
            <summary className="cursor-pointer font-black text-fg">Зміст</summary>
            <Toc sections={sections} />
          </details>
          <div className="hidden rounded-2xl border border-line bg-card p-3 lg:block">
            <p className="px-2 text-xs font-black uppercase tracking-wide text-subtle">Зміст</p>
            <Toc sections={sections} />
          </div>
        </nav>

        <div className="min-w-0 space-y-6">
          <article className={`arena-card ${GUIDE_PROSE} space-y-10`}>
            {sections.map((s) => (
              <section key={s.id} id={s.id} className="scroll-mt-24">
                <h2>{s.title}</h2>
                {s.body}
              </section>
            ))}
          </article>

          <section aria-labelledby="sources-h" className="arena-card">
            <h2 id="sources-h" className="text-lg font-black text-fg">
              Джерела
            </h2>
            <p className="mt-1 text-sm text-muted">Перевірено {guide.updated?.date ?? RESOURCES_UPDATED}. Дати й правила можуть змінитися — звіряйся з офіційними сайтами.</p>
            <ul className="mt-3 space-y-1.5 text-sm">
              {sources.map((key) => {
                const src = SOURCES[key];
                return (
                  <li key={key} className="flex items-start gap-2">
                    <ExternalLink className="mt-0.5 size-3.5 shrink-0 text-subtle" aria-hidden />
                    <span className="min-w-0">
                      <a href={src.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-accent underline underline-offset-2">
                        {src.label}
                      </a>{" "}
                      <span className="text-muted">— {src.publisher}</span>
                      {"official" in src && src.official ? <span className="ml-1.5 arena-chip">офіційно</span> : null}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>

          <PageSpot place="resources" />

          <Disclaimer />

          <nav aria-label="Інші матеріали" className="grid gap-3 sm:grid-cols-2">
            {prev ? (
              <Link href={`/resources/${prev.slug}`} className="group rounded-2xl border border-line bg-card p-4 transition hover:border-line-strong hover:bg-accent-soft/40">
                <span className="flex items-center gap-1 text-xs font-bold text-subtle">
                  <ArrowLeft className="size-3.5" aria-hidden /> Попереднє
                </span>
                <span className="mt-1 block font-black text-fg group-hover:text-accent">{prev.short}</span>
              </Link>
            ) : (
              <span className="hidden sm:block" />
            )}
            {next ? (
              <Link href={`/resources/${next.slug}`} className="group rounded-2xl border border-line bg-card p-4 text-right transition hover:border-line-strong hover:bg-accent-soft/40">
                <span className="flex items-center justify-end gap-1 text-xs font-bold text-subtle">
                  Далі <ArrowRight className="size-3.5" aria-hidden />
                </span>
                <span className="mt-1 block font-black text-fg group-hover:text-accent">{next.short}</span>
              </Link>
            ) : (
              <Link href="/resources" className="group rounded-2xl border border-line bg-card p-4 text-right transition hover:border-line-strong hover:bg-accent-soft/40">
                <span className="flex items-center justify-end gap-1 text-xs font-bold text-subtle">
                  Усі матеріали <ArrowRight className="size-3.5" aria-hidden />
                </span>
                <span className="mt-1 block font-black text-fg group-hover:text-accent">Ресурси НМТ</span>
              </Link>
            )}
          </nav>
        </div>
      </div>
    </div>
  );
}
