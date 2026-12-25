import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { TERMS_VERSION, isAutoUsername } from "@nmt-arena/shared";
import { createServerSupabase } from "@/lib/supabase/server";
import { ConsentForm } from "@/components/onboarding/ConsentForm";
import { formatDate } from "@/components/ui/format";
import { safeNextPath } from "@/lib/redirect";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Ласкаво просимо", robots: { index: false } };

export default async function WelcomePage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const params = await searchParams;
  const supabase = createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login?next=/welcome");
  const next = safeNextPath(params.next, "/install");
  const { data: me } = await supabase.rpc("get_my_profile").maybeSingle();
  const chooseUsername = isAutoUsername(me?.username);
  const upToDate = !chooseUsername && !!me?.terms_accepted_at && me.terms_version === TERMS_VERSION;

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <div className="arena-card">
        <div className="text-5xl" aria-hidden>👋</div>
        <h1 className="mt-4 text-3xl font-black sm:text-4xl">
          Ласкаво просимо до НМТ Арени{me ? `, ${me.display_name ?? me.username}` : ""}!
        </h1>
        {upToDate ? (
          <>
            <p className="mt-6 rounded-2xl bg-arena-50 p-4 font-bold text-arena-800 dark:bg-arena-950 dark:text-arena-100">
              Ти вже прийняв(-ла) правила {formatDate(me?.terms_accepted_at)}. Усе готово!
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href={next} className="arena-button">Продовжити</Link>
              <Link href="/profile/me" className="arena-button-secondary">Мій профіль</Link>
            </div>
          </>
        ) : (
          <>
            <p className="mt-3 text-muted">
              {me?.terms_accepted_at
                ? chooseUsername && me.terms_version === TERMS_VERSION
                  ? "Обери нік, під яким тебе бачитимуть у рейтингу."
                  : "Ми оновили Умови використання та Політику конфіденційності. Переглянь їх і підтверди згоду, щоб продовжити."
                : "Лишився один крок. Прийми правила й вкажи рік народження."}
            </p>
            <ul className="mt-4 space-y-1 text-sm text-muted">
              <li>✅ Розширення читає лише сторінки тестів на zno.osvita.ua.</li>
              <li>✅ Ми не продаємо дані.</li>
              <li>✅ Акаунт і всі дані можна експортувати або видалити в налаштуваннях.</li>
              <li>✏️ Школу, місто й область можна додати пізніше у своєму профілі. Їх бачать лише учасники твоїх груп.</li>
            </ul>
            <div className="mt-6"><ConsentForm next={next} chooseUsername={chooseUsername} /></div>
          </>
        )}
      </div>
    </div>
  );
}
