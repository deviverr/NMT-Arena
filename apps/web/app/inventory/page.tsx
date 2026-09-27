import Link from "next/link";
import { redirect } from "next/navigation";
import { Backpack, BadgeCheck, Coins, ReceiptText, Sparkles, Store } from "lucide-react";
import { createServerSupabase } from "@/lib/supabase/server";
import { InventoryGrid } from "@/components/shop/InventoryGrid";
import type { Cosmetic, ShopUser } from "@/components/shop/cosmetics";

export const dynamic = "force-dynamic";

type InventoryEvent = {
  id: string;
  event_type: string;
  title_ua: string;
  amount_coins: number | null;
  created_at: string;
  cosmetics?: { name_ua: string; type: string; rarity: string } | null;
  badge_definitions?: { name_ua: string; emoji: string } | null;
};

const icons: Record<string, typeof Backpack> = {
  backpack: Backpack,
  cosmetic: Sparkles,
  promo: Coins,
  ad_reward: Coins,
  badge: BadgeCheck,
  receipt: ReceiptText
};

export default async function InventoryPage() {
  const supabase = createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  const [{ data: eventsRaw }, { data: cosmetics }, { data: badges }, { data: purchases }, { data: loadout }, { data: me }] = await Promise.all([
    supabase.from("inventory_events").select("*, cosmetics(name_ua, type, rarity), badge_definitions(name_ua, emoji)").eq("user_id", auth.user.id).order("created_at", { ascending: false }).limit(100),
    supabase.from("user_cosmetics").select("acquired_at, cosmetics(*)").eq("user_id", auth.user.id).order("acquired_at", { ascending: false }),
    supabase.from("user_badges").select("*, badge_definitions(name_ua, emoji)").eq("user_id", auth.user.id).order("earned_at", { ascending: false }),
    supabase.from("purchases").select("*").eq("user_id", auth.user.id).order("created_at", { ascending: false }).limit(30),
    supabase.from("profile_loadout").select("*").eq("user_id", auth.user.id).maybeSingle(),
    supabase.rpc("get_my_profile").maybeSingle()
  ]);
  const ownedItems = (cosmetics ?? []).map((row) => row.cosmetics).filter(Boolean) as unknown as Cosmetic[];
  const user: ShopUser | null = me ? { username: me.username, display_name: me.display_name, avatar_url: me.avatar_url, total_xp: me.total_xp } : null;
  const events = (eventsRaw ?? []) as unknown as InventoryEvent[];

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-black sm:text-4xl">Інвентар</h1>
          <p className="mt-1 text-muted">Твоя колекція, бейджі, рюкзаки, промо-нагороди та чеки.</p>
        </div>
        <Link href="/shop" className="arena-button-secondary self-start sm:self-auto"><Store className="size-5" aria-hidden />До магазину</Link>
      </header>

      <section className="grid grid-cols-3 gap-2 sm:gap-4">
        {[
          ["Косметика", ownedItems.length],
          ["Бейджі", badges?.length ?? 0],
          ["Покупки", purchases?.length ?? 0]
        ].map(([label, value]) => (
          <div key={label} className="rounded-3xl border border-line bg-card p-3 text-center sm:p-5 sm:text-left">
            <p className="text-2xl font-black tabular-nums sm:text-3xl">{value}</p>
            <p className="text-xs font-bold text-subtle sm:text-sm">{label}</p>
          </div>
        ))}
      </section>

      <section aria-labelledby="collection-title" className="space-y-3">
        <h2 id="collection-title" className="text-xl font-black sm:text-2xl">Колекція</h2>
        <InventoryGrid items={ownedItems} loadout={loadout ?? null} user={user} />
      </section>

      <section className="arena-card">
        <h2 className="text-xl font-black sm:text-2xl">Стрічка інвентаря</h2>
        {events.length === 0 ? (
          <p className="mt-3 text-muted">Поки що немає записів. Купи предмет, активуй промокод або забери рекламний рюкзак.</p>
        ) : (
          <ul className="mt-4 space-y-2">
            {events.map((event) => {
              const Icon = icons[event.event_type] ?? Sparkles;
              return (
                <li key={event.id} className="flex items-center gap-3 rounded-2xl bg-inset px-3 py-3 sm:px-4">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-card text-accent"><Icon className="size-5" aria-hidden /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-black">{event.badge_definitions?.emoji ? `${event.badge_definitions.emoji} ` : ""}{event.cosmetics?.name_ua ?? event.badge_definitions?.name_ua ?? event.title_ua}</p>
                    <p className="text-sm text-subtle">{new Date(event.created_at).toLocaleString("uk-UA")}</p>
                  </div>
                  {event.amount_coins != null && <span className="shrink-0 font-black text-coin">{event.amount_coins > 0 ? "+" : ""}{event.amount_coins.toLocaleString("uk-UA")} ₴</span>}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
