import Link from "next/link";
import type { Metadata } from "next";
import { Backpack, Coins, LogIn } from "lucide-react";
import { createServerSupabase, createServiceSupabase } from "@/lib/supabase/server";
import { ShopStore } from "@/components/shop/ShopStore";
import { WatchAdButton } from "@/components/shop/WatchAdButton";
import { PromoCodeForm } from "@/components/shop/PromoCodeForm";
import { F2PBadgeCard } from "@/components/shop/F2PBadgeCard";
import { pickDaily, type Cosmetic, type Loadout, type ShopUser } from "@/components/shop/cosmetics";
import { isLiqpayConfigured } from "@/lib/payments/liqpay";
import { kyivDateString, kyivDayStart } from "@/lib/kyiv";
import { AD_MAX_PER_DAY, AD_REWARD_COINS, adNonceKey } from "@/lib/ads";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Магазин",
  description: "Рамки аватара, теми HUD, кольори ніку та значки за гривеньки ₴.",
  alternates: { canonical: "/shop" }
};


export default async function ShopPage() {
  const supabase = createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();

  const [{ data: cosmetics }, { data: packs }] = await Promise.all([
    supabase.from("cosmetics").select("*").eq("is_active", true).order("type"),
    supabase.from("coin_packs").select("*").eq("is_active", true).order("price_uah")
  ]);
  const items = (cosmetics ?? []) as Cosmetic[];

  let owned: number[] = [];
  let loadout: Loadout | null = null;
  let coinBalance = 0;
  let user: ShopUser | null = null;
  let adsRemaining = 0;
  let f2p = { owned: false, donor: false, price: 1_000_000, coinOnlyOwned: 0, coinOnlyTotal: 0 };

  if (auth.user) {
    const service = createServiceSupabase();
    const [{ data: ownedRows }, { data: loadoutRow }, { data: profile }, paid, coinOnly, badgeRows, f2pBadge, adsToday] = await Promise.all([
      supabase.from("user_cosmetics").select("cosmetic_id").eq("user_id", auth.user.id),
      supabase.from("profile_loadout").select("*").eq("user_id", auth.user.id).maybeSingle(),
      supabase.rpc("get_my_profile").maybeSingle(),
      supabase.from("purchases").select("id", { count: "exact", head: true }).eq("user_id", auth.user.id).eq("status", "paid"),
      supabase.from("cosmetics").select("id").not("coin_price", "is", null).is("money_price_uah", null).eq("is_active", true),
      supabase.from("user_badges").select("badge_definitions(slug)").eq("user_id", auth.user.id),
      supabase.from("badge_definitions").select("coin_price, donor_coin_price").eq("slug", "f2p").maybeSingle(),
      service
        .from("coin_events")
        .select("id", { count: "exact", head: true })
        .eq("user_id", auth.user.id)
        .eq("reason", "rewarded_ad")
        .gte("created_at", kyivDayStart().toISOString())
    ]);
    owned = (ownedRows ?? []).map((row) => row.cosmetic_id);
    loadout = loadoutRow ?? null;
    coinBalance = profile?.coin_balance ?? 0;
    adsRemaining = Math.max(0, AD_MAX_PER_DAY - (adsToday.count ?? 0));
    user = profile
      ? { username: profile.username, display_name: profile.display_name, avatar_url: profile.avatar_url, total_xp: profile.total_xp }
      : null;
    const ownedSet = new Set(owned);
    const donor = (paid.count ?? 0) > 0;
    f2p = {
      owned: Boolean((badgeRows.data ?? []).some((row) => row.badge_definitions?.slug === "f2p")),
      donor,
      price: donor ? (f2pBadge.data?.donor_coin_price ?? 1_000_000) : (f2pBadge.data?.coin_price ?? 0),
      coinOnlyOwned: (coinOnly.data ?? []).filter((item) => ownedSet.has(item.id)).length,
      coinOnlyTotal: coinOnly.data?.length ?? 0
    };
  }

  const featured = pickDaily(
    items.filter((item) => item.coin_price != null).sort((a, b) => a.id - b.id),
    kyivDateString()
  );
  const adClient = process.env.ADSENSE_CLIENT || process.env.NEXT_PUBLIC_ADSENSE_CLIENT || "";
  const adTest = (process.env.ADSENSE_TEST || process.env.NEXT_PUBLIC_ADSENSE_TEST) === "true";

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-black sm:text-4xl">Магазин</h1>
          <p className="mt-1 max-w-xl text-muted">Прикрась профіль і HUD за гривеньки ₴. Косметика не впливає на XP чи рейтинг.</p>
        </div>
        {auth.user ? (
          <div className="flex items-stretch gap-2">
            <div className="flex flex-1 items-center gap-3 rounded-3xl bg-gradient-to-br from-amber-300 to-amber-500 px-4 py-3 text-amber-950 shadow-sm sm:flex-none">
              <span className="grid size-10 place-items-center rounded-2xl bg-white/40"><Coins className="size-5" aria-hidden /></span>
              <div>
                <p className="text-xs font-black uppercase tracking-wide opacity-75">Баланс</p>
                <p className="text-2xl font-black tabular-nums leading-none">₴ {coinBalance.toLocaleString("uk-UA")}</p>
              </div>
            </div>
            <Link href="/inventory" className="arena-button-secondary px-4" aria-label="Інвентар">
              <Backpack className="size-5" aria-hidden />
              <span className="hidden sm:inline">Інвентар</span>
            </Link>
          </div>
        ) : (
          <Link className="arena-button" href="/login?next=/shop"><LogIn className="size-5" aria-hidden />Увійти, щоб купувати</Link>
        )}
      </header>

      <ShopStore
        cosmetics={items}
        packs={packs ?? []}
        owned={owned}
        loadout={loadout}
        authed={Boolean(auth.user)}
        balance={coinBalance}
        user={user}
        featuredId={featured?.id ?? null}
        paymentsEnabled={isLiqpayConfigured()}
      />

      {auth.user && (
        <section aria-label="Бонуси" className="grid items-stretch gap-4 md:grid-cols-2 xl:grid-cols-3">
          <WatchAdButton adClient={adClient} testMode={adTest} enabled={Boolean(adNonceKey())} remaining={adsRemaining} reward={AD_REWARD_COINS} />
          <PromoCodeForm />
          <F2PBadgeCard {...f2p} />
        </section>
      )}
    </div>
  );
}
