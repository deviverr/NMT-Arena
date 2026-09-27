import type { Metadata } from "next";
import Link from "next/link";
import { Backpack, Coffee, Heart, PiggyBank, Server, Wallet } from "lucide-react";
import { runtimeEnv } from "@/components/support/env";
import { KOFI_URL, MONOBANK_JAR_URL, SUPPORT_EMAIL } from "@/components/legal/meta";
import { SupportersWall } from "@/components/support/SupportersWall";
import { CopyButton } from "@/components/support/CopyButton";
import { BACKPACK_PRICES_UAH } from "@/components/legal/meta";
import { PageHeader, PageShell } from "@/components/legal/Shell";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Підтримати проєкт",
  description: "Навчання в НМТ Арені безкоштовне. Підтримай проєкт через банку Monobank, Ko-fi, рюкзак гривеньок (LiqPay) або криптовалюту — отримай 💚 бейдж і рамку профілю.",
  alternates: { canonical: "/support" }
};

const costs = [
  ["Сервер і база даних", "VPS, резервні копії, моніторинг — щоб рейтинг працював 24/7, навіть у сесію НМТ."],
  ["Домен і захист", "Домен nmt-arena.fun, Cloudflare, SSL."],
  ["Магазини розширень", "Реєстрація розробника в Chrome Web Store та Apple Developer Program (99 $ на рік)."],
  ["Час розробки", "Нові функції, модерація і перевірка скарг на списування."]
];

const perks = [
  ["💚", "Бейдж і рамка профілю", "Зелена позначка біля імені в рейтингах і рамка аватара."],
  ["❄️", "До 5 заморозок стріку", "+1 заморозка за кожні 30 днів підтримки (максимум 5). Вона рятує стрік, якщо пропустиш день."],
  ["🧪", "Ранній доступ", "Нові функції раніше за інших."],
  ["📜", "Стіна підтримки", "Твоє ім’я на цій сторінці (якщо хочеш)."]
];

export default function SupportPage() {
  const kofi = runtimeEnv("NEXT_PUBLIC_KOFI_URL") ?? runtimeEnv("NEXT_PUBLIC_SUPPORT_URL") ?? KOFI_URL;
  const prices = BACKPACK_PRICES_UAH.join(" / ");
  const monobank = runtimeEnv("NEXT_PUBLIC_MONOBANK_JAR_URL") ?? MONOBANK_JAR_URL;
  const crypto = [
    { label: "USDT (мережа TRC-20)", value: runtimeEnv("NEXT_PUBLIC_CRYPTO_USDT_TRC20") },
    { label: "Bitcoin (BTC)", value: runtimeEnv("NEXT_PUBLIC_CRYPTO_BTC") },
    { label: "Ethereum (ETH, ERC-20)", value: runtimeEnv("NEXT_PUBLIC_CRYPTO_ETH") },
    { label: "Toncoin (TON)", value: runtimeEnv("NEXT_PUBLIC_CRYPTO_TON") }
  ].filter((c): c is { label: string; value: string } => Boolean(c.value));

  return (
    <PageShell width="5xl">
      <PageHeader
        title="Підтримати НМТ Арену 💚"
        description="НМТ Арена — незалежний проєкт одного розробника. Без нав’язливої реклами, без продажу даних і без платних переваг у рейтингу. Якщо проєкт тобі допомагає — можеш підтримати його роботу."
      />

      <section className="grid gap-4 md:grid-cols-2">
        <div className="arena-card">
          <h2 className="flex items-center gap-2 text-2xl font-black">
            <Server className="size-6 text-arena-600" aria-hidden />
            На що йдуть кошти
          </h2>
          <ul className="mt-4 space-y-3">
            {costs.map(([title, body]) => (
              <li key={title}>
                <b>{title}</b>
                <p className="text-sm text-slate-600 dark:text-arena-100/80">{body}</p>
              </li>
            ))}
          </ul>
        </div>
        <div className="arena-card">
          <h2 className="flex items-center gap-2 text-2xl font-black">
            <Heart className="size-6 text-emerald-600" aria-hidden />
            Що отримують підтримувачі
          </h2>
          <ul className="mt-4 space-y-3">
            {perks.map(([emoji, title, body]) => (
              <li key={title} className="flex gap-3">
                <span className="text-2xl" aria-hidden>
                  {emoji}
                </span>
                <span>
                  <b>{title}</b>
                  <span className="block text-sm text-slate-600 dark:text-arena-100/80">{body}</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-4 rounded-2xl bg-arena-50 p-3 text-sm font-bold dark:bg-arena-950">
            Жодних бустів XP чи переваг у рейтингу — чесна гра для всіх. Статус підтримувача діє 30 днів за кожні ~3 $ (≈120 грн), строки сумуються.
          </p>
        </div>
      </section>

      <section className="arena-card space-y-5" aria-labelledby="ways-h">
        <h2 id="ways-h" className="text-2xl font-black">
          Способи підтримки
        </h2>

        <div className="rounded-3xl border-2 border-arena-300 bg-arena-50/60 p-5 dark:border-arena-700 dark:bg-arena-950/40">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="flex items-center gap-2 text-xl font-black">
              <PiggyBank className="size-5" aria-hidden />
              Банка Monobank
            </h3>
            <span className="rounded-full bg-arena-500 px-2.5 py-0.5 text-xs font-black text-white">Найзручніше в Україні</span>
          </div>
          <p className="mt-2 text-slate-600 dark:text-arena-100/80">
            Будь-яка сума в гривнях: картка будь-якого українського банку, Apple Pay або Google Pay — без реєстрації. Щоб отримати перки, <b>додай у коментар свій «@username»</b>. Перки з банки нараховуються вручну протягом кількох днів — якщо щось не так, напиши на{" "}
            <a href={`mailto:${SUPPORT_EMAIL}`} className="font-bold underline">
              {SUPPORT_EMAIL}
            </a>
            .
          </p>
          <a href={monobank} target="_blank" rel="noopener noreferrer" className="arena-button mt-4">
            Поповнити банку
          </a>
        </div>

        <div className="rounded-3xl border border-arena-100 p-5 dark:border-arena-900">
          <h3 className="flex items-center gap-2 text-xl font-black">
            <Coffee className="size-5" aria-hidden />
            Ko-fi — картка, Apple/Google Pay, PayPal
          </h3>
          <p className="mt-2 text-slate-600 dark:text-arena-100/80">
            Зручно, якщо платиш іноземною карткою чи PayPal. Щоб перки нарахувалися автоматично, <b>напиши свій нікнейм у форматі «@username» у повідомленні</b> до донату (або використай ту ж пошту, що й в акаунті НМТ Арени). PayPal доступний через Ko-fi.
          </p>
          <a href={kofi} target="_blank" rel="noopener noreferrer" className="arena-button-secondary mt-4">
            Підтримати на Ko-fi
          </a>
        </div>

        <div className="rounded-3xl border border-arena-100 p-5 dark:border-arena-900">
          <h3 className="flex items-center gap-2 text-xl font-black">
            <Backpack className="size-5" aria-hidden />
            Рюкзак гривеньок — картка, Apple/Google Pay (LiqPay)
          </h3>
          <p className="mt-2 text-slate-600 dark:text-arena-100/80">
            Купи рюкзак гривеньок за {prices} грн у магазині — ти отримаєш ігрову валюту для косметики, а проєкт — підтримку. Оплата через LiqPay, гривеньки зараховуються автоматично. Це покупка цифрового товару (не пожертва), тож на неї поширюються <Link href="/terms#payments" className="font-bold underline">умови покупок</Link> і права споживача.
          </p>
          <Link href="/shop" className="arena-button-secondary mt-4">
            До магазину
          </Link>
        </div>

        {crypto.length > 0 && (
          <div className="rounded-3xl border border-arena-100 p-5 dark:border-arena-900">
            <h3 className="flex items-center gap-2 text-xl font-black">
              <Wallet className="size-5" aria-hidden />
              Криптовалюта
            </h3>
            <p className="mt-2 text-slate-600 dark:text-arena-100/80">
              Уважно перевір мережу перед переказом — кошти, надіслані в іншій мережі, не повернути. Для отримання перків надішли хеш транзакції та нікнейм на{" "}
              <a href={`mailto:${SUPPORT_EMAIL}`} className="font-bold underline">
                {SUPPORT_EMAIL}
              </a>
              .
            </p>
            <ul className="mt-4 space-y-3">
              {crypto.map((c) => (
                <li key={c.label} className="rounded-2xl bg-arena-50 p-3 dark:bg-arena-950">
                  <p className="text-sm font-black">{c.label}</p>
                  <div className="mt-1 flex flex-col gap-2 sm:flex-row sm:items-center">
                    <code className="min-w-0 flex-1 break-all font-mono text-sm">{c.value}</code>
                    <CopyButton value={c.value} label="Копіювати адресу" />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        <p className="text-sm text-slate-500 dark:text-arena-100/60">
          Пожертви добровільні й не повертаються, окрім випадків, передбачених законом. Якщо тобі менше 18 років — будь ласка, попроси дозволу в батьків. Детальніше — в <Link href="/terms#donations" className="underline">Умовах використання</Link>.
        </p>
      </section>

      <section className="arena-card" aria-labelledby="wall-h">
        <h2 id="wall-h" className="text-2xl font-black">
          Стіна підтримки
        </h2>
        <p className="mb-4 mt-1 text-sm text-slate-600 dark:text-arena-100/80">Дякуємо всім, хто допомагає проєкту жити! Хочеш залишитись анонімним — познач приватний донат на Ko-fi.</p>
        <SupportersWall />
      </section>

      <section className="arena-card">
        <h2 className="text-2xl font-black">Інші способи допомогти</h2>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-slate-600 dark:text-arena-100/80">
          <li>Розкажи про НМТ Арену однокласникам і вчителям.</li>
          <li>Постав відгук розширенню в магазині.</li>
          <li>
            Повідом про помилку на{" "}
            <a href={`mailto:${SUPPORT_EMAIL}`} className="underline">
              {SUPPORT_EMAIL}
            </a>{" "}
            або на{" "}
            <a href="https://github.com/deviverr/NMT-Arena" className="underline" target="_blank" rel="noopener noreferrer">
              GitHub
            </a>
            .
          </li>
        </ul>
      </section>
    </PageShell>
  );
}
