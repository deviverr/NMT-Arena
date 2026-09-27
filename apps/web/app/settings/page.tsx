import Link from "next/link";
import { redirect } from "next/navigation";
import { Edit3, Settings, ShieldCheck, User } from "lucide-react";
import { createServerSupabase } from "@/lib/supabase/server";
import { SettingsForm } from "@/components/profile/SettingsForm";
import { AccountDataPanel } from "@/components/profile/AccountDataPanel";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const supabase = createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login?error=auth");

  // Private columns (email_notifications, consent) come from get_my_profile().
  const { data: profile } = await supabase.rpc("get_my_profile").maybeSingle();
  if (!profile) redirect("/profile/edit");

  const profileHref = `/profile/${encodeURIComponent(profile.username)}`;

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <div>
        <div className="flex items-center gap-2 text-arena-700 dark:text-arena-100">
          <Settings className="size-6" aria-hidden />
          <span className="font-black uppercase tracking-wide text-sm">Акаунт</span>
        </div>
        <h1 className="mt-2 text-4xl font-black">Налаштування</h1>
        <p className="mt-2 text-muted">
          Параметри акаунта та сайту. Зовнішній вигляд профілю редагується окремо.
        </p>
      </div>

      <section className="grid gap-4 md:grid-cols-2">
        <Link href={profileHref} className="arena-card transition hover:-translate-y-0.5 hover:shadow-soft">
          <User className="size-7 text-accent" aria-hidden />
          <h2 className="mt-3 text-2xl font-black">Мій профіль</h2>
          <p className="mt-1 text-muted">
            Публічна сторінка @{profile.username}.
          </p>
        </Link>
        <Link href="/profile/edit" className="arena-card transition hover:-translate-y-0.5 hover:shadow-soft">
          <Edit3 className="size-7 text-accent" aria-hidden />
          <h2 className="mt-3 text-2xl font-black">Редагувати профіль</h2>
          <p className="mt-1 text-muted">
            Аватар, опис, школа, місто та соцмережі.
          </p>
        </Link>
      </section>

      <SettingsForm emailNotifications={Boolean(profile.email_notifications)} />

      <AccountDataPanel username={profile.username} showSocials={Boolean(profile.show_socials)} fairPlay={Boolean(profile.fair_play_enabled)} />

      <section className="arena-card">
        <ShieldCheck className="size-7 text-accent" aria-hidden />
        <h2 className="mt-3 text-2xl font-black">Безпека та приватність</h2>
        <p className="mt-1 text-muted">
          Результати тестів, профільні дані та інвентар зберігаються для роботи XP, стріків, груп і лідербордів.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href="/privacy-policy" className="arena-button-secondary">Політика конфіденційності</Link>
          <Link href="/terms" className="arena-button-secondary">Умови</Link>
        </div>
      </section>
    </div>
  );
}
