import { ExternalLink } from "lucide-react";
import { GuideLayout, guideMetadata, type GuideSection } from "@/components/resources/GuideLayout";
import { ArenaCta, Callout } from "@/components/resources/ui";

export const metadata = guideMetadata("useful-links");

type LinkItem = { label: string; href: string; note: string; official?: boolean };

function LinkGrid({ items }: { items: LinkItem[] }) {
  return (
    <ul className="!mt-4 !list-none !space-y-0 !pl-0 grid gap-2 sm:grid-cols-2">
      {items.map((item) => (
        <li key={item.href}>
          <a
            href={item.href}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-full items-start justify-between gap-3 rounded-2xl border border-line bg-card p-4 !no-underline transition hover:border-line-strong hover:bg-accent-soft/40"
          >
            <span className="min-w-0">
              <span className="flex flex-wrap items-center gap-2 font-black text-fg">
                {item.label}
                {item.official ? <span className="arena-chip">офіційно</span> : null}
              </span>
              <span className="mt-1 block text-sm font-normal text-muted">{item.note}</span>
              <span className="mt-1 block truncate text-xs font-semibold text-subtle">{item.href.replace(/^https:\/\//, "").replace(/\/$/, "")}</span>
            </span>
            <ExternalLink className="mt-1 size-4 shrink-0 text-subtle" aria-hidden />
          </a>
        </li>
      ))}
    </ul>
  );
}

const official: LinkItem[] = [
  { label: "УЦОЯО — testportal.gov.ua", href: "https://testportal.gov.ua/", note: "Головне джерело: календар, реєстрація, правила НМТ.", official: true },
  { label: "Реєстрація для участі в НМТ", href: "https://my.testportal.gov.ua/registration/nmt", note: "Сервіс реєстрації та персональний кабінет учасника (працює в період реєстрації).", official: true },
  { label: "Демонстраційні варіанти НМТ", href: "https://testportal.gov.ua/demonstratsijni-varianty-nmt/", note: "Офіційні демоваріанти в реальному інтерфейсі тесту.", official: true },
  { label: "Правила проходження НМТ", href: "https://testportal.gov.ua/pravyla-prohodzhennya-nmt/", note: "Що брати, що заборонено, як проходить тест.", official: true },
  { label: "Запитання-відповіді УЦОЯО", href: "https://testportal.gov.ua/zapytannya-vidpovidi-nmt-2026/", note: "Офіційні відповіді на часті запитання.", official: true },
  { label: "МОН України", href: "https://mon.gov.ua/", note: "Порядок прийому, умови вступу, новини освіти.", official: true },
  { label: "Електронний кабінет вступника", href: "https://vstup.edbo.gov.ua/", note: "Подання заяв на вступ, рейтингові списки.", official: true },
  { label: "Калькулятор конкурсного бала", href: "https://vstup.edbo.gov.ua/konkurs-calculator", note: "Розрахунок бала з коефіцієнтами спеціальності.", official: true },
  { label: "Дія", href: "https://diia.gov.ua/", note: "Цифрові документи; через Дію можна створити кабінет учасника НМТ.", official: true },
  { label: "YouTube-канал УЦОЯО", href: "https://www.youtube.com/@UCEQA", note: "Відеоінструкції та роз’яснення від УЦОЯО.", official: true }
];

const practice: LinkItem[] = [
  { label: "Українська мова — zno.osvita.ua", href: "https://zno.osvita.ua/ukrainian/", note: "Тести минулих років і тематичні добірки." },
  { label: "Математика — zno.osvita.ua", href: "https://zno.osvita.ua/mathematics/", note: "Тести минулих років і тематичні добірки." },
  { label: "Історія України — zno.osvita.ua", href: "https://zno.osvita.ua/ukraine-history/", note: "Тести за періодами й темами." },
  { label: "Англійська — zno.osvita.ua", href: "https://zno.osvita.ua/english/", note: "Читання, граматика, лексика." },
  { label: "Біологія — zno.osvita.ua", href: "https://zno.osvita.ua/biology/", note: "Тести минулих років." },
  { label: "Хімія — zno.osvita.ua", href: "https://zno.osvita.ua/chemistry/", note: "Тести минулих років." },
  { label: "Фізика — zno.osvita.ua", href: "https://zno.osvita.ua/physics/", note: "Тести минулих років." },
  { label: "Географія — zno.osvita.ua", href: "https://zno.osvita.ua/geography/", note: "Тести минулих років." }
];

const learning: LinkItem[] = [
  { label: "Всеукраїнська школа онлайн", href: "https://lms.e-school.net.ua/", note: "Безкоштовні курси й тренувальні варіанти НМТ від МОН." },
  { label: "Освіта.ua", href: "https://osvita.ua/", note: "Новини про НМТ і вступ, таблиці переведення балів, калькулятори." },
  { label: "iLearn", href: "https://ilearn.org.ua/", note: "Безкоштовна платформа підготовки до НМТ." }
];

const sections: GuideSection[] = [
  {
    id: "official",
    title: "Офіційні джерела",
    body: (
      <>
        <LinkGrid items={official} />
        <Callout type="warning" title="Остерігайся фейків">
          <p>Реєстрація на НМТ — лише на домені testportal.gov.ua, а подання заяв — на vstup.edbo.gov.ua. Ніхто не має права брати гроші за «гарантовану реєстрацію» чи «результати НМТ».</p>
        </Callout>
      </>
    )
  },
  {
    id: "practice",
    title: "Тести для тренування",
    body: (
      <>
        <p>На zno.osvita.ua зібрані тести минулих років з усіх предметів. З розширенням НМТ Арени кожен пройдений тест приносить XP і рахується у твоєму стріку.</p>
        <LinkGrid items={practice} />
        <ArenaCta href="/install" title="Тести на zno.osvita.ua + XP і рейтинг" cta="Встановити розширення">
          <p>Безкоштовно для Chrome, Edge, Firefox і Safari.</p>
        </ArenaCta>
      </>
    )
  },
  {
    id: "learning",
    title: "Безкоштовні навчальні платформи",
    body: <LinkGrid items={learning} />
  }
];

export default function Page() {
  return (
    <GuideLayout
      slug="useful-links"
      lead="Лише перевірені посилання: офіційні сайти УЦОЯО, МОН і ЄДЕБО, тести для тренування та безкоштовні платформи. Усі посилання перевірено 27.09.2026."
      sections={sections}
      sources={["basics2026", "registrationService", "demo", "edbo", "youtube"]}
    />
  );
}
