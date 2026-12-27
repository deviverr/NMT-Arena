import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, Download, ShieldCheck } from "lucide-react";
import { createServerSupabase } from "@/lib/supabase/server";

// Set once the extension is published (see .env.production.example).
const chromeStoreUrl = process.env.NEXT_PUBLIC_CHROME_STORE_URL || null;

export const metadata: Metadata = {
  title: "Встановлення розширення",
  description: "Як встановити розширення НМТ Арена, підключити акаунт і отримувати XP за тести НМТ на zno.osvita.ua.",
  alternates: { canonical: "/install" }
};

export default async function InstallPage({ searchParams }: { searchParams: Promise<{ connected?: string }> }) {
  const params = await searchParams;
  const { data: auth } = await createServerSupabase().auth.getUser();
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      {params.connected ? <div className="rounded-3xl border border-line-strong bg-arena-50 p-4 font-bold text-arena-800 dark:bg-arena-950 dark:text-arena-100">Акаунт підключено. Тепер відкрий вікно розширення.</div> : null}
      <div className="arena-card">
        <Download className="size-10 text-accent" aria-hidden />
        <h1 className="mt-4 text-4xl font-black">Встановлення розширення</h1>
        <p className="mt-2 text-muted">Розширення працює на zno.osvita.ua, читає результат тесту й надсилає його в НМТ Арену, а вона нараховує XP.</p>
        {chromeStoreUrl ? null : (
          <p className="mt-4 rounded-2xl bg-coin-soft px-4 py-3 font-bold">Розширення ще готується до виходу в магазинах браузерів. Щойно воно з&apos;явиться, кнопка встановлення буде тут.</p>
        )}
        <div className="mt-6 flex flex-wrap gap-3">
          {chromeStoreUrl ? <a href={chromeStoreUrl} className="arena-button" target="_blank" rel="noopener noreferrer">Встановити з Chrome Web Store</a> : null}
          {auth.user ? null : <Link href="/login?source=extension&next=/install" className={chromeStoreUrl ? "arena-button-secondary" : "arena-button"}>Увійти в акаунт</Link>}
        </div>
        {auth.user ? <p className="mt-4 font-bold text-accent">Ти вже в акаунті: після встановлення відкрий цю сторінку ще раз, і розширення підключиться саме.</p> : null}
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {[
          ["1 · Встанови", "Додай розширення НМТ Арена з магазину свого браузера і закріпи його на панелі."],
          ["2 · Підключи акаунт", "Увійди в акаунт на цьому сайті або прямо у вікні розширення через Google, Discord чи пошту."],
          ["3 · Проходь тести", "Відкрий тест на zno.osvita.ua - XP, гривеньки та стрік нарахуються автоматично."]
        ].map(([title, body]) => (
          <div key={title} className="arena-card">
            <CheckCircle2 className="size-7 text-accent" aria-hidden />
            <h2 className="mt-3 text-xl font-black">{title}</h2>
            <p className="mt-1 text-muted">{body}</p>
          </div>
        ))}
      </div>
      <div className="arena-card">
        <ShieldCheck className="size-8 text-accent" aria-hidden />
        <h2 className="mt-3 text-2xl font-black">Приватність</h2>
        <p className="mt-2 text-muted">Розширення надсилає лише результат, предмет, час проходження, URL тесту і технічні ознаки для захисту від нечесної гри. Вміст інших сайтів не читається.</p>
        <p className="mt-2 text-sm text-subtle">На сайті є позначена неперсоналізована реклама, а аналітика й реклама Google на сторінках працюють лише за вашою згодою. Деталі - у <a className="underline" href="/privacy-policy">Політиці конфіденційності</a>.</p>
      </div>
    </div>
  );
}
