import type { LucideIcon } from "lucide-react";
import {
  BookOpenCheck,
  Brain,
  CalendarDays,
  Calculator,
  CircleHelp,
  ClipboardCheck,
  GraduationCap,
  Library,
  Link2,
  NotebookPen,
  Route,
  Sparkles
} from "lucide-react";

/** Date shown on every resources page ("Оновлено: …"). Bump after re-verifying facts. */
export const RESOURCES_UPDATED = "27.09.2026";
/** Same date in ISO form for JSON-LD dateModified. */
export const RESOURCES_UPDATED_ISO = "2026-09-27";
/** Status of the 2027 calendar and rules: checked more often than the rest. */
export const NMT2027_UPDATED = "27.12.2026";
export const NMT2027_UPDATED_ISO = "2026-12-27";
export const SITE = "https://nmt-arena.fun";

export type GuideGroup = "basics" | "prep" | "after";

export type Guide = {
  slug: string;
  /** Page H1 and <title>. */
  title: string;
  /** Short card label on the hub. */
  short: string;
  /** Meta description (≤ 160 chars). */
  description: string;
  icon: LucideIcon;
  group: GuideGroup;
  minutes: number;
  /** When it was checked, if later than RESOURCES_UPDATED. */
  updated?: { date: string; iso: string };
};

export const GROUP_LABELS: Record<GuideGroup, string> = {
  basics: "Основи НМТ",
  prep: "Підготовка",
  after: "Тест і вступ"
};

// Order = reading order (drives prev/next navigation).
export const GUIDES: Guide[] = [
  {
    slug: "what-is-nmt",
    title: "Що таке НМТ: формат, предмети, тривалість",
    short: "Що таке НМТ",
    description: "Національний мультипредметний тест простими словами: 3 обов’язкові предмети + 1 на вибір, два етапи по 120 хвилин, кількість завдань з кожного предмета.",
    icon: BookOpenCheck,
    group: "basics",
    minutes: 5
  },
  {
    slug: "dates-2027",
    title: "НМТ-2027: дати і що вже відомо",
    short: "Дати НМТ-2027",
    updated: { date: NMT2027_UPDATED, iso: NMT2027_UPDATED_ISO },
    description: "Статус календаря НМТ-2027 станом на грудень 2026 року і дати НМТ-2026 як орієнтир: реєстрація, основні й додаткові сесії, результати, вступ.",
    icon: CalendarDays,
    group: "basics",
    minutes: 4
  },
  {
    slug: "registration",
    title: "Реєстрація на НМТ: покрокова інструкція",
    short: "Реєстрація",
    description: "Як зареєструватися на НМТ на сайті УЦОЯО: документи, РНОКПП, довідка зі школи, реєстрація через Дію, випускники минулих років, особливі умови, ТОТ.",
    icon: NotebookPen,
    group: "basics",
    minutes: 7
  },
  {
    slug: "scoring",
    title: "Бали НМТ: тестовий бал, шкала 100–200 і конкурсний бал",
    short: "Бали і шкала 100–200",
    description: "Як тестовий бал переводять у шкалу 100–200, які пороги «склав / не склав», максимальні бали з предметів і як рахують конкурсний бал для вступу.",
    icon: Calculator,
    group: "basics",
    minutes: 6
  },
  {
    slug: "subjects",
    title: "Предмети НМТ: що в тестах і як готуватися",
    short: "Поради з предметів",
    description: "Українська мова, математика, історія України та предмети на вибір: кількість і форми завдань, типові пастки й практичні поради для кожного предмета.",
    icon: Library,
    group: "prep",
    minutes: 9
  },
  {
    slug: "study-plan",
    title: "План підготовки до НМТ: 6 місяців і 12 тижнів",
    short: "План підготовки",
    description: "Готові плани підготовки до НМТ на 6 місяців і 12 тижнів: цілі на кожен тиждень, інтервальні повторення, пробні тести й щоденний ритм зі стріками.",
    icon: Route,
    group: "prep",
    minutes: 8
  },
  {
    slug: "motivation",
    title: "Мотивація і ментальне здоров’я під час підготовки",
    short: "Мотивація і спокій",
    description: "Як не вигоріти під час підготовки до НМТ: сон, режим, робота з тривогою, що робити в день провалу і де шукати підтримку.",
    icon: Brain,
    group: "prep",
    minutes: 5
  },
  {
    slug: "test-day",
    title: "День НМТ: чекліст і правила",
    short: "День тесту",
    description: "Що взяти на НМТ, коли прийти, що заборонено, як проходять два етапи і що робити після тесту. Чекліст на вечір перед тестом і на ранок.",
    icon: ClipboardCheck,
    group: "after",
    minutes: 5
  },
  {
    slug: "admission",
    title: "Від НМТ до вступу: електронний кабінет, заяви, бюджет",
    short: "Вступ після НМТ",
    description: "Як працює вступ на бакалаврат після НМТ: електронний кабінет вступника, скільки заяв можна подати, пріоритети, бюджет і контракт, ключові дати.",
    icon: GraduationCap,
    group: "after",
    minutes: 7
  },
  {
    slug: "useful-links",
    title: "Корисні посилання для підготовки до НМТ",
    short: "Корисні посилання",
    description: "Перевірені офіційні сайти і безкоштовні ресурси: УЦОЯО, демоваріанти НМТ, тести на zno.osvita.ua, ЄДЕБО, Всеукраїнська школа онлайн, Дія.",
    icon: Link2,
    group: "after",
    minutes: 3
  },
  {
    slug: "faq",
    title: "НМТ: часті запитання",
    short: "Часті запитання",
    description: "Короткі відповіді на найпоширеніші запитання про НМТ: скільки разів можна складати, чи платно, скільки діє результат, що робити, якщо не подолав поріг.",
    icon: CircleHelp,
    group: "after",
    minutes: 5
  }
];

export const HUB_ICON = Sparkles;

export function getGuide(slug: string): Guide {
  const guide = GUIDES.find((g) => g.slug === slug);
  if (!guide) throw new Error(`Unknown resources guide: ${slug}`);
  return guide;
}
