import type { Metadata } from "next";
import Link from "next/link";
import { SUPPORT_EMAIL } from "@/components/legal/meta";
import { PageHeader, PageShell } from "@/components/legal/Shell";
import { LEGAL_PROSE } from "@/components/legal/prose";

export const metadata: Metadata = {
  title: "Чесна гра - НМТ Арена",
  description: "Як НМТ Арена виявляє використання ШІ та списування під час тестів, які бувають санкції і як їх оскаржити.",
  alternates: { canonical: "/fair-play" }
};

const signals = [
  ["🚪", "Вихід зі сторінки тесту", "Скільки разів і як довго ти був на інших вкладках чи вікнах."],
  ["📋", "Вставка й копіювання", "Кількість вставок і копіювань тексту на сторінці тесту (без самого тексту)."],
  ["⏱️", "Темп відповідей", "Надто швидкі чи «роботоподібні» відповіді, нереально короткий час на тест."],
  ["🧩", "ШІ-розширення", "Елементи відомих ШІ-помічників, вбудовані прямо в сторінку тесту."],
  ["🛡️", "Вкладки ШІ (режим чесної гри)", "Лише якщо ти ввімкнув режим: чи були відкриті chatgpt.com, gemini.google.com тощо. Тільки назва сервісу."],
  ["📊", "Статистика тесту", "Порівняння з тим, скільки часу зазвичай займає цей тест в інших учасників."]
];

const ladder = [
  ["1-ше за 30 днів", "−100 XP", "24 години"],
  ["2-ге", "−250 XP", "72 години"],
  ["3-тє", "−500 XP", "7 днів"],
  ["4-те і далі", "−1000 XP", "30 днів"]
];

export default function FairPlayPage() {
  return (
    <PageShell width="5xl">
      <PageHeader title="Чесна гра 🛡️" description="Рейтинг має сенс, лише коли всі грають чесно. ШІ може розв’язати тест за тебе, але НМТ за тебе не складе." />

      <section className="arena-card">
        <h2 className="text-2xl font-black">Правила</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="rounded-3xl bg-arena-50 p-4 dark:bg-arena-950">
            <p className="font-black">✅ Можна</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
              <li>Чернетка, калькулятор там, де його дозволяє НМТ, довідкові матеріали тесту</li>
              <li>Короткі перерви і відповідь на повідомлення</li>
              <li>Розбирати помилки з ШІ <b>після</b> завершення тесту</li>
              <li>Проходити тест повторно, щоб закріпити матеріал</li>
            </ul>
          </div>
          <div className="rounded-3xl bg-red-50 p-4 dark:bg-red-950/50">
            <p className="font-black">❌ Не можна</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
              <li>ChatGPT, Gemini, Claude, Copilot, DeepSeek та інші ШІ під час тесту</li>
              <li>Гуглити відповіді чи просити когось підказати</li>
              <li>Боти, скрипти, підробка запитів, кілька акаунтів</li>
              <li>Використовувати баги для накрутки XP чи гривеньок</li>
              <li>Автоматизувати рекламу за винагороду, домовлятися про результат дуелей</li>
            </ul>
          </div>
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-2xl font-black">Що аналізує система</h2>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {signals.map(([emoji, title, body]) => (
            <li key={title} className="arena-card">
              <div className="text-3xl" aria-hidden>
                {emoji}
              </div>
              <h3 className="mt-2 font-black">{title}</h3>
              <p className="mt-1 text-sm text-muted">{body}</p>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-muted">Ми не бачимо твій екран, не записуємо відео, не читаємо історію браузера і вміст інших сайтів.</p>
      </section>

      <section className="arena-card">
        <h2 className="text-2xl font-black">Що відбувається із сесією</h2>
        <ul className="mt-3 space-y-2">
          <li><b className="text-arena-700 dark:text-arena-200">Чесно (80–100)</b> — повний XP.</li>
          <li><b className="text-amber-700 dark:text-amber-300">Відволікання (50–79)</b> — XP зменшено вдвічі.</li>
          <li><b className="text-red-700 dark:text-red-300">Порушення (&lt;50 або робота у вкладці ШІ)</b> — сесію не зараховано (0 XP, без гривеньок, квестів, прогресу дуелей і сезону), можливі санкції. Сумнівні випадки перевіряє модератор вручну.</li>
        </ul>
      </section>

      <section className="arena-card">
        <h2 className="text-2xl font-black">Санкції</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[420px] text-left">
            <thead className="text-sm text-subtle">
              <tr>
                <th scope="col" className="py-2 pr-3">Порушення</th>
                <th scope="col" className="pr-3">Штраф</th>
                <th scope="col">Позначка 🤖</th>
              </tr>
            </thead>
            <tbody>
              {ladder.map(([n, xp, badge]) => (
                <tr key={n} className="border-t border-line">
                  <td className="py-2 pr-3 font-bold">{n}</td>
                  <td className="pr-3">{xp}</td>
                  <td>{badge}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-muted">
          Позначку «🤖 Підозра на використання ШІ» бачать у профілі, рейтингах і вчителі твоїх груп. Вона тимчасова й зникає автоматично. За систематичні порушення — приховування з рейтингів (тіньовий бан) або блокування.
        </p>
      </section>

      <section className="arena-card">
        <h2 className="text-2xl font-black">Сталася помилка?</h2>
        <p className="mt-2 text-muted">
          Автоматика може помилятися — особливо з тими, хто знає матеріал дуже добре. Напиши на <a className="font-bold underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> протягом 30 днів: нікнейм, дата й час тесту, коротке пояснення. Відповімо протягом 14 днів; якщо ми помилились, XP повернеться, а позначка зникне.
        </p>
        <p className="mt-3 text-sm text-subtle">
          Повні правила — в <Link href="/terms#fair-play" className="underline">Умовах використання</Link>.
        </p>
      </section>
    </PageShell>
  );
}
