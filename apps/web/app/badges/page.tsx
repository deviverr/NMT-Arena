import type { Metadata } from "next";
import Link from "next/link";
import { badges, getBadgeProgress } from "@nmt-arena/shared";
import { Sparkles } from "lucide-react";
import { createServerSupabase } from "@/lib/supabase/server";
import { Reveal } from "@/components/shared/Reveal";

export const metadata: Metadata = {
  title: "Бейджі",
  description: "Повна колекція бейджів НМТ Арени - за стріки, нічні сесії, ідеальні результати та рідкісні досягнення.",
  alternates: { canonical: "/badges" }
};

export const dynamic = "force-dynamic";

export default async function BadgesPage() {
  const supabase = createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();

  // Map of earned badge slug -> earned date for the signed-in user.
  const earned = new Map<string, string>();
  let progressStats = {};
  if (auth.user) {
    const [{ data }, { data: profile }, inventory, duels, coinOnly, ownedCoinOnly] = await Promise.all([
      supabase
      .from("user_badges")
      .select("earned_at, badge_definitions(slug)")
        .eq("user_id", auth.user.id),
      supabase.from("profiles").select("tests_completed,current_streak,longest_streak,current_rank").eq("id", auth.user.id).maybeSingle(),
      supabase.from("inventory_events").select("id", { count: "exact", head: true }).eq("user_id", auth.user.id),
      supabase.from("duels").select("id", { count: "exact", head: true }).eq("winner_id", auth.user.id),
      supabase.from("cosmetics").select("id").not("coin_price", "is", null).is("money_price_uah", null).eq("is_active", true),
      supabase.from("user_cosmetics").select("cosmetic_id").eq("user_id", auth.user.id)
    ]);
    for (const row of data ?? []) {
      const slug = (row as { badge_definitions?: { slug?: string } }).badge_definitions?.slug;
      if (slug) earned.set(slug, (row as { earned_at: string }).earned_at);
    }
    const ownedSet = new Set((ownedCoinOnly.data ?? []).map((row) => row.cosmetic_id));
    progressStats = {
      ...profile,
      inventory_count: inventory.count ?? 0,
      duel_wins: duels.count ?? 0,
      coin_only_cosmetics_total: coinOnly.data?.length ?? 0,
      coin_only_cosmetics_owned: (coinOnly.data ?? []).filter((item) => ownedSet.has(item.id)).length
    };
  }

  const earnedCount = badges.filter((b) => earned.has(b.slug)).length;
  const totalXpFromBadges = badges.reduce((sum, b) => sum + (earned.has(b.slug) ? b.xpReward : 0), 0);
  const groups = [
    { key: "common", title: "Звичайні бейджі", items: badges.filter((b) => !b.isRare) },
    { key: "rare", title: "✨ Рідкісні бейджі", items: badges.filter((b) => b.isRare) }
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6">
      <Reveal className="arena-card flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-black sm:text-4xl">Бейджі 🏅</h1>
          <p className="mt-2 max-w-2xl text-muted">
            Збирай досягнення за стріки, нічні сесії, ідеальні результати та рідкісні подвиги. Кожен бейдж дає бонусні XP.
          </p>
        </div>
        {auth.user ? (
          <div className="flex shrink-0 gap-3 text-center">
            <div className="rounded-3xl bg-arena-50 px-5 py-3 dark:bg-arena-950">
              <div className="text-2xl font-black tabular-nums">{earnedCount}<span className="text-subtle">/{badges.length}</span></div>
              <div className="text-xs text-subtle">зібрано</div>
            </div>
            <div className="rounded-3xl bg-amber-50 px-5 py-3 dark:bg-amber-950">
              <div className="text-2xl font-black tabular-nums text-amber-700 dark:text-amber-300">+{totalXpFromBadges.toLocaleString("uk-UA")}</div>
              <div className="text-xs text-subtle">XP за бейджі</div>
            </div>
          </div>
        ) : (
          <Link href="/login" className="arena-button shrink-0">Увійти, щоб збирати</Link>
        )}
      </Reveal>

      {auth.user && (
        <div className="h-3 overflow-hidden rounded-full bg-arena-100 dark:bg-arena-900">
          <div
            className="h-full rounded-full bg-gradient-to-r from-arena-500 to-amber-400 transition-all duration-700"
            style={{ width: `${Math.round((earnedCount / badges.length) * 100)}%` }}
          />
        </div>
      )}

      {groups.map((group) => (
        <section key={group.key}>
          <h2 className="text-2xl font-black">{group.title}</h2>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4 xl:grid-cols-5">
            {group.items.map((badge, i) => {
              const isEarned = earned.has(badge.slug);
              const date = earned.get(badge.slug);
              const progress = getBadgeProgress(badge.slug, progressStats);
              return (
                <Reveal key={badge.slug} delay={i * 0.04}>
                  <div
                    className={`group relative h-full overflow-hidden rounded-3xl border p-4 transition hover:-translate-y-1 hover:shadow-soft ${
                      isEarned
                        ? "border-line-strong bg-card"
                        : "border-transparent bg-inset opacity-70"
                    }`}
                  >
                    {badge.isRare && (
                      <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                        <Sparkles className="size-3" /> рідкісний
                      </span>
                    )}
                    <div className={`text-4xl transition-transform group-hover:scale-110 ${isEarned ? "" : "grayscale"}`}>
                      {isEarned ? badge.emoji : "🔒"}
                    </div>
                    <h3 className="mt-3 font-black">{badge.nameUa}</h3>
                    <p className="mt-1 text-sm text-muted">{badge.descriptionUa}</p>
                    <div className="mt-3 flex items-center justify-between text-xs font-bold">
                      <span className="text-amber-600 dark:text-amber-300">+{badge.xpReward} XP</span>
                      {isEarned && date && (
                        <span className="text-arena-600 dark:text-arena-300">✓ {new Date(date).toLocaleDateString("uk-UA")}</span>
                      )}
                    </div>
                    {!isEarned && auth.user && (
                      <div className="mt-3">
                        <div className="h-2 overflow-hidden rounded-full bg-card">
                          <div className="h-full rounded-full bg-arena-500" style={{ width: `${progress.percent}%` }} />
                        </div>
                        <p className="mt-1 text-xs font-bold text-subtle">{progress.current}/{progress.goal}</p>
                      </div>
                    )}
                  </div>
                </Reveal>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
