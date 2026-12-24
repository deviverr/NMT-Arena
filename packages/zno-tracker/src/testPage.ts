import { parseTestKey } from "@nmt-arena/shared";

/**
 * A zno.osvita.ua test page (see __fixtures__/*-test.html):
 *   .test-title h1                         test title
 *   #wrap > .task-card#qN > form.q-test    one card per question
 *   .counter "Завдання 1 з 22"             question count
 *   input.q-radio / input.inptext          answer inputs
 */
export type TestPageInfo = { test_key: string; question_count: number | undefined; title: string | undefined };

export function parseTestPage(doc: Document, url: string): TestPageInfo | null {
  const key = parseTestKey(url);
  if (!key) return null;
  const wrap = doc.querySelector("#wrap");
  if (!wrap) return null;
  const cards = wrap.querySelectorAll(".task-card[id^='q']");
  const forms = wrap.querySelectorAll(".task-card form.q-test");
  if (cards.length === 0 || forms.length === 0) return null;

  let count: number | undefined;
  const counter = wrap.querySelector(".task-card .counter")?.textContent ?? "";
  const m = counter.match(/з\s*(\d+)/);
  if (m) count = Number(m[1]);
  if (!count || count < cards.length) count = cards.length;
  const title = (doc.querySelector(".test-title h1")?.textContent ?? doc.title).replace(/\s+/g, " ").trim().slice(0, 200) || undefined;
  return { test_key: key.key, question_count: count >= 3 && count <= 200 ? count : undefined, title };
}

/** Question number (1-based) for an answer input inside a test card, or null. */
export function questionIndexOf(target: EventTarget | null): number | null {
  if (!(target instanceof Element)) return null;
  if (!target.matches("input.q-radio, input.inptext, input[type='radio'], input[type='text'], label, .marker")) return null;
  const card = target.closest("#wrap .task-card[id^='q']");
  if (!card) return null;
  const n = Number(card.id.slice(1));
  return Number.isInteger(n) && n > 0 ? n : null;
}

/** Any zno.osvita.ua page with answerable task cards (incl. topic "tag-…" and list pages). */
export function looksLikeTestPage(doc: Document): boolean {
  return Boolean(doc.querySelector("#wrap .task-card form.q-test"));
}
