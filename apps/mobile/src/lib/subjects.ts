import { subjects } from "@nmt-arena/shared";

/** zno.osvita.ua section page per subject (where the user picks a test). */
export const SUBJECT_ZNO_URL: Record<string, string> = {
  ukrainian: "https://zno.osvita.ua/ukrainian/",
  math: "https://zno.osvita.ua/mathematics/",
  history: "https://zno.osvita.ua/ukraine-history/",
  english: "https://zno.osvita.ua/english/",
  biology: "https://zno.osvita.ua/biology/",
  physics: "https://zno.osvita.ua/physics/",
  chemistry: "https://zno.osvita.ua/chemistry/",
  geography: "https://zno.osvita.ua/geography/"
};

export const ZNO_HOME = "https://zno.osvita.ua/";

export const subjectBySlug = (slug: string | null | undefined) => subjects.find((s) => s.slug === slug) ?? null;
export { subjects };
