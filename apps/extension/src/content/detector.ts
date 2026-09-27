import { ZNO_SECTION_TO_SUBJECT, parseTestKey, subjects } from "@nmt-arena/shared";
import { extractResultMarkup } from "../lib/xhr";

/**
 * Parser for the real zno.osvita.ua result markup.
 *
 * When the user presses "Завершити тест", znoscript8.js `sendEndResult()` POSTs to
 * /users/znotest/ and `resultExit(data.result)` does:
 *   $('.tasks-numbers').html(data.list)   // <span class="qN number super|good|bad">N</span>…
 *   $('#wrap').html(data.quest)           // .q-info.res > .blue-block-test-results + one .task-card per question
 *
 * Result block (see __fixtures__/*-result.html):
 *   <div class="test-bal">Ваш тестовий бал: <strong>4</strong> з 32 можливих.</div>
 *   <div class="reit-name">Ваш рейтинговий бал: <strong>не склав|100..200</strong> з 200 можливих.</div>
 *   <div class="time">Витрачено часу: <strong>1 хв.</strong> з 60 запропонованих</div>
 *
 * Submitted score = fully-correct questions (`.number.super`), total = number of questions.
 */
export type ZnoResult = {
  score: number;
  total_questions: number;
  /** "тестовий бал" (raw points) as shown by the site */
  test_points: { score: number; max: number } | null;
  /** НМТ 100–200 scale; null when the site says "не склав"; undefined when absent */
  nmt_score: number | null | undefined;
  subject_slug?: string;
  test_key: string;
};

const subjectSlugs = new Set<string>(subjects.map((s) => s.slug));

export function subjectFromUrl(url: string): string | undefined {
  const key = parseTestKey(url);
  if (!key) return undefined;
  const slug = ZNO_SECTION_TO_SUBJECT[key.section];
  return slug && subjectSlugs.has(slug) ? slug : undefined;
}

const text = (el: Element | null | undefined) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();

export function parseZnoResult(doc: Document, url: string): ZnoResult | null {
  const key = parseTestKey(url);
  if (!key) return null;
  const wrap = doc.querySelector("#wrap");
  if (!wrap) return null;
  const block = wrap.querySelector(".blue-block-test-results");
  const testBal = block?.querySelector(".test-bal");
  if (!block || !testBal) return null;

  // Raw points "4 з 32"
  const pointsMatch = text(testBal).match(/(\d+)\s*з\s*(\d+)/);
  const test_points = pointsMatch ? { score: Number(pointsMatch[1]), max: Number(pointsMatch[2]) } : null;

  // НМТ 100–200 scale
  let nmt_score: number | null | undefined;
  for (const el of Array.from(block.querySelectorAll(".reit-name"))) {
    if (!/рейтингов/i.test(text(el))) continue;
    const strong = text(el.querySelector("strong"));
    const n = Number(strong);
    nmt_score = Number.isInteger(n) && n >= 100 && n <= 200 ? n : /не\s*склав/i.test(strong) ? null : undefined;
    break;
  }

  // Questions rendered in the result (one .task-card each; the summary block is repeated at the bottom).
  const cards = Array.from(wrap.querySelectorAll(".task-card[id^='q']"));
  const total = cards.length;
  if (total < 3 || total > 200) return null;

  // Authoritative per-question verdict from the server-rendered .tasks-numbers list.
  const numbers = Array.from(doc.querySelectorAll("#tasks-numbers .number, .tasks-numbers .number"));
  const judged = numbers.filter((n) => /\b(super|good|bad)\b/.test(n.className));
  let score: number;
  if (judged.length === total) {
    score = judged.filter((n) => n.classList.contains("super")).length;
  } else {
    // Fallback: a question counts as correct when the site awarded it points and every
    // correct marker was also the user's answer (".marker.ok.otvet"), or points > 0 for open answers.
    score = cards.filter((card) => {
      const points = Number(text(card.querySelector(".kilk-baliv strong")));
      if (!(points > 0)) return false;
      const ok = card.querySelectorAll(".marker.ok");
      if (ok.length === 0) return true;
      return Array.from(ok).every((m) => m.classList.contains("otvet"));
    }).length;
  }
  if (score < 0 || score > total) return null;

  return { score, total_questions: total, test_points, nmt_score, subject_slug: subjectFromUrl(url), test_key: key.key };
}

/**
 * Same parser, fed from the intercepted "finish test" XHR JSON instead of the live DOM.
 * The markup is parsed into an inert document (DOMParser never runs scripts or loads images).
 */
export function parseZnoXhrResult(responseText: string, url: string): ZnoResult | null {
  const markup = extractResultMarkup(responseText);
  if (!markup) return null;
  const parser = new DOMParser();
  const inert = (html: string) => Array.from(parser.parseFromString(html, "text/html").body.childNodes);
  const doc = parser.parseFromString("<!doctype html><html><body></body></html>", "text/html");
  const numbers = doc.createElement("div");
  numbers.className = "tasks-numbers";
  numbers.id = "tasks-numbers";
  numbers.append(...inert(markup.list));
  const wrap = doc.createElement("div");
  wrap.id = "wrap";
  wrap.append(...inert(markup.quest));
  doc.body.append(numbers, wrap);
  return parseZnoResult(doc, url);
}
