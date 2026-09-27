import Link from "next/link";
import { CheckCircle2, Download, ShieldCheck } from "lucide-react";

export default async function InstallPage({ searchParams }: { searchParams: Promise<{ connected?: string }> }) {
  const params = await searchParams;
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      {params.connected ? <div className="rounded-3xl border border-line-strong bg-arena-50 p-4 font-bold text-arena-800 dark:bg-arena-950 dark:text-arena-100">Акаунт підключено. Тепер відкрий popup розширення.</div> : null}
      <div className="arena-card">
        <Download className="size-10 text-accent" aria-hidden />
        <h1 className="mt-4 text-4xl font-black">Встановлення розширення</h1>
        <p className="mt-2 text-muted">Розширення працює на zno.osvita.ua, читає результат тесту, рахує XP і надсилає валідовану сесію в НМТ Арена.</p>
        <Link href="/login?source=extension" className="arena-button mt-6">Підключити акаунт</Link>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {[
          ["1 · Встанови", "Додай розширення НМТ Арена з Chrome Web Store (кнопка з'явиться після релізу) і закріпи його на панелі."],
          ["2 · Підключи акаунт", "Натисни «Підключити акаунт» вище або увійди прямо в попапі розширення через Google, Discord чи пошту."],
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
        <p className="mt-2 text-muted">Розширення надсилає лише результат, предмет, час проходження, URL тесту і технічний fingerprint для античіту. Вміст інших сайтів не читається.</p>
        <p className="mt-2 text-sm text-subtle">На сайті за вашою згодою працює знеособлена аналітика, неперсоналізована реклама та оплати (LiqPay). Деталі - у <a className="underline" href="/privacy-policy">Політиці конфіденційності</a>.</p>
      </div>
    </div>
  );
}
