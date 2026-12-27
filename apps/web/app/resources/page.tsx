import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarClock, Clock, ExternalLink, Flame, Puzzle, Trophy } from "lucide-react";
import { Disclaimer } from "@/components/resources/GuideLayout";
import { PageSpot } from "@/components/spots/PageSpot";
import { GROUP_LABELS, GUIDES, NMT2027_UPDATED, RESOURCES_UPDATED, RESOURCES_UPDATED_ISO, SITE, type GuideGroup } from "@/components/resources/guides";
import { KeyFacts } from "@/components/resources/ui";

export const metadata: Metadata = {
  title: "Ресурси для підготовки до НМТ: гайди, дати, бали, плани",
  description: "Безкоштовна база знань про НМТ українською: формат і предмети, реєстрація, дати НМТ-2027, бали 100–200, план підготовки, день тесту, вступ і корисні посилання.",
  alternates: { canonical: "/resources" },
  openGraph: {
    type: "website",
    title: "Ресурси для підготовки до НМТ — НМТ Арена",
    description: "Гайди про НМТ: формат, реєстрація, дати, бали, плани підготовки та вступ.",
    url: `${SITE}/resources`,
    siteName: "НМТ Арена",
    locale: "uk_UA",
    images: ["/share.png"]
  }
};

const groups: GuideGroup[] = ["basics", "prep", "after"];

const quickLinks = [
  { label: "testportal.gov.ua", note: "УЦОЯО — офіційно", href: "https://testportal.gov.ua/" },
  { label: "Демоваріанти НМТ", note: "реальний інтерфейс тесту", href: "https://testportal.gov.ua/demonstratsijni-varianty-nmt/" },
  { label: "vstup.edbo.gov.ua", note: "кабінет вступника", href: "https://vstup.edbo.gov.ua/" },
  { label: "zno.osvita.ua", note: "тести для тренування", href: "https://zno.osvita.ua/ukrainian/" }
];

const features = [
  { icon: Puzzle, title: "Розширення", body: "Тести на zno.osvita.ua дають XP і рахуються в рейтингу.", href: "/install" },
  { icon: Flame, title: "Щоденні виклики", body: "Один тест дня — і стрік росте.", href: "/challenges" },
  { icon: Trophy, title: "Рейтинги", body: "Порівняй себе з іншими за кожним предметом.", href: "/leaderboard" }
];

export default function ResourcesPage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Ресурси для підготовки до НМТ",
    url: `${SITE}/resources`,
    inLanguage: "uk",
    dateModified: RESOURCES_UPDATED_ISO,
    hasPart: GUIDES.map((g) => ({ "@type": "Article", headline: g.title, url: `${SITE}/resources/${g.slug}` }))
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      <header className="rounded-3xl border border-line bg-gradient-to-br from-accent-soft via-card to-card p-6 sm:p-10">
        <p className="arena-chip">Оновлено: {RESOURCES_UPDATED}</p>
        <h1 className="mt-3 max-w-3xl text-3xl font-black leading-tight text-fg sm:text-5xl">Усе про НМТ — зрозуміло і в одному місці</h1>
        <p className="mt-4 max-w-2xl text-lg text-muted">
          Формат тесту, реєстрація, дати, бали, плани підготовки й вступ. Кожен факт — з посиланням на джерело, щоб ти міг перевірити.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/resources/what-is-nmt" className="arena-button">
            Почати з основ
            <ArrowRight className="size-4" aria-hidden />
          </Link>
          <Link href="/resources/study-plan" className="arena-button-secondary">
            План підготовки
          </Link>
        </div>
      </header>

      <section aria-labelledby="status-h" className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="rounded-3xl border border-coin/30 bg-coin-soft p-5 sm:p-6">
          <h2 id="status-h" className="flex items-center gap-2 text-xl font-black text-fg">
            <CalendarClock className="size-5 text-coin" aria-hidden />
            Статус НМТ-2027
          </h2>
          <p className="mt-2 text-fg/85">
            Станом на {NMT2027_UPDATED} <b>календар НМТ-2027 ще не затверджено</b>, а правила вступу-2027 ухвалюють. Для орієнтиру: у 2026 році реєстрація тривала 5 березня — 2 квітня, основні сесії — 20 травня — 25 червня.
          </p>
          <Link href="/resources/dates-2027" className="mt-3 inline-flex items-center gap-1 font-bold text-accent underline underline-offset-2">
            Що відомо зараз <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
        <div className="arena-card">
          <h2 className="text-xl font-black text-fg">НМТ у цифрах (2026)</h2>
          <KeyFacts
            facts={[
              { value: "3 + 1", label: "предмети" },
              { value: "2 × 120", label: "хвилин" },
              { value: "100–200", label: "шкала" },
              { value: "до 10", label: "заяв на вступ" }
            ]}
            compact
          />
        </div>
      </section>

      {groups.map((group) => (
        <section key={group} aria-labelledby={`g-${group}`}>
          <h2 id={`g-${group}`} className="text-2xl font-black text-fg">
            {GROUP_LABELS[group]}
          </h2>
          <div className={`mt-4 grid gap-3 sm:grid-cols-2 ${GUIDES.filter((g) => g.group === group).length % 4 === 0 ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
            {GUIDES.filter((g) => g.group === group).map((g) => {
              const Icon = g.icon;
              return (
                <Link
                  key={g.slug}
                  href={`/resources/${g.slug}`}
                  className="group flex flex-col rounded-3xl border border-line bg-card p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-line-strong hover:shadow-soft dark:shadow-none"
                >
                  <span className="grid size-11 place-items-center rounded-2xl bg-accent-soft text-accent-soft-fg">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <span className="mt-3 text-lg font-black leading-snug text-fg group-hover:text-accent">{g.short}</span>
                  <span className="mt-1 flex-1 text-sm text-muted">{g.description}</span>
                  <span className="mt-3 flex items-center gap-1 text-xs font-bold text-subtle">
                    <Clock className="size-3.5" aria-hidden /> {g.minutes} хв
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      ))}

      <section aria-labelledby="arena-h" className="rounded-3xl border border-line-strong/60 bg-gradient-to-br from-accent-soft to-card p-5 sm:p-8">
        <h2 id="arena-h" className="text-2xl font-black text-fg">
          Готуйся в ігровому режимі
        </h2>
        <p className="mt-1 max-w-2xl text-muted">НМТ Арена перетворює звичайні тести на zno.osvita.ua на гру: XP, ранги, стріки, дуелі з друзями. Навчання безкоштовне.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {features.map((f) => {
            const Icon = f.icon;
            return (
              <Link key={f.href} href={f.href} className="group rounded-2xl border border-line bg-card p-4 transition hover:border-line-strong">
                <Icon className="size-6 text-accent" aria-hidden />
                <span className="mt-2 block font-black text-fg group-hover:text-accent">{f.title}</span>
                <span className="mt-0.5 block text-sm text-muted">{f.body}</span>
              </Link>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="quick-h">
        <h2 id="quick-h" className="text-2xl font-black text-fg">
          Швидкі посилання
        </h2>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {quickLinks.map((l) => (
            <a
              key={l.href}
              href={l.href}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-card px-4 py-3 transition hover:border-line-strong hover:bg-accent-soft/40"
            >
              <span className="min-w-0">
                <span className="block truncate font-black text-fg">{l.label}</span>
                <span className="block text-xs text-muted">{l.note}</span>
              </span>
              <ExternalLink className="size-4 shrink-0 text-subtle" aria-hidden />
            </a>
          ))}
        </div>
        <Link href="/resources/useful-links" className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-accent underline underline-offset-2">
          Усі корисні посилання <ArrowRight className="size-4" aria-hidden />
        </Link>
      </section>

      <PageSpot place="resources" />

      <Disclaimer />
    </div>
  );
}
