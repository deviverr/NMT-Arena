import type { Metadata } from "next";
import Link from "next/link";
import { KOFI_URL, MONOBANK_JAR_URL, SUPPORT_EMAIL } from "@/components/legal/meta";
import { PageHeader, PageShell } from "@/components/legal/Shell";
import { LEGAL_PROSE } from "@/components/legal/prose";

export const metadata: Metadata = {
  title: "Про проєкт і контакти",
  description: "НМТ Арена — незалежний проєкт для підготовки до НМТ. Хто його робить, навіщо і як зв’язатися.",
  alternates: { canonical: "/about" }
};

export default function AboutPage() {
  return (
    <PageShell width="4xl">
      <PageHeader title="Про НМТ Арену 🏟️" description="Незалежний проєкт, який робить підготовку до НМТ трохи веселішою." />
      <section className={`arena-card ${LEGAL_PROSE}`}>
        <h2>Навіщо це все</h2>
        <p>
          Готуватися до НМТ щодня важко: тести одноманітні, а прогрес непомітний. НМТ Арена додає до знайомих тестів на zno.osvita.ua те, що працює в іграх: досвід, ранги, стріки, бейджі, щоденні виклики, дуелі, сезони і змагання з друзями та класом. А система чесної гри стежить, щоб перемагали ті, хто справді вчиться, а не ті, хто краще користується ChatGPT.
        </p>
        <h2>Хто ми</h2>
        <p>
          Проєкт створює і підтримує незалежний розробник з України. Ми не пов’язані з УЦОЯО, МОН, zno.osvita.ua чи osvita.ua. Код проєкту відкритий на{" "}
          <a href="https://github.com/deviverr/NMT-Arena" target="_blank" rel="noopener noreferrer">
            GitHub
          </a>
          .
        </p>
        <h2>Принципи</h2>
        <ul>
          <li>Навчання безкоштовне для учнів і вчителів; за гроші — лише необов’язкова косметика й гривеньки.</li>
          <li>Жодних платних переваг у XP чи рейтингу.</li>
          <li>Реклама — лише добровільна, за винагороду; персоналізована реклама й аналітика — лише за згодою (неповнолітнім персоналізованої реклами немає); дані не продаємо.</li>
          <li>Мінімум даних і повний контроль над ними — експорт і видалення в один клік.</li>
        </ul>
      </section>
      <section className={`arena-card ${LEGAL_PROSE}`} id="contacts">
        <h2>Контакти</h2>
        <ul>
          <li>
            Підтримка, питання, оскарження санкцій, запити щодо даних: <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
          </li>
          <li>
            Помилки та ідеї:{" "}
            <a href="https://github.com/deviverr/NMT-Arena/issues" target="_blank" rel="noopener noreferrer">
              GitHub Issues
            </a>
          </li>
          <li>
            Підтримати проєкт: <Link href="/support">сторінка підтримки</Link>,{" "}
            <a href={MONOBANK_JAR_URL} target="_blank" rel="noopener noreferrer">
              банка Monobank
            </a>{" "}
            або{" "}
            <a href={KOFI_URL} target="_blank" rel="noopener noreferrer">
              Ko-fi
            </a>
          </li>
        </ul>
        <p>Для шкіл і вчителів: якщо хочете використовувати НМТ Арену з класом чи потрібна допомога — напишіть, ми відповімо.</p>
        <p>
          Корисне: <Link href="/resources">гайди про НМТ</Link>. Документи: <Link href="/terms">Умови використання</Link> · <Link href="/privacy-policy">Політика конфіденційності</Link> · <Link href="/fair-play">Чесна гра</Link> · <Link href="/faq">FAQ</Link>
        </p>
      </section>
    </PageShell>
  );
}
