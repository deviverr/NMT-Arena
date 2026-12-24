"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Backpack, Check, Clock, Coins, Lock, LogIn, ShoppingBag, Sparkles, Star } from "lucide-react";
import { cn } from "@/lib/utils";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { ItemPreview, type AppliedLook } from "@/components/shop/ItemPreview";
import { BackpackShop } from "@/components/shop/BackpackShop";
import {
  RARITY,
  TYPE_LABELS,
  TYPE_ORDER,
  TYPE_SINGULAR,
  TYPE_TO_SLOT,
  rarityOf,
  type CoinPack,
  type Cosmetic,
  type Loadout,
  type ShopUser
} from "@/components/shop/cosmetics";

type Props = {
  cosmetics: Cosmetic[];
  packs: CoinPack[];
  owned: number[];
  loadout: Loadout | null;
  authed: boolean;
  balance: number;
  user: ShopUser | null;
  featuredId: number | null;
  paymentsEnabled: boolean;
};

type ItemState = "login" | "buy" | "poor" | "equip" | "equipped" | "owned" | "soon" | "unavailable";

const PACKS_TAB = "packs";

function fmt(n: number) {
  return n.toLocaleString("uk-UA");
}

export function ShopStore({ cosmetics, packs, owned, loadout, authed, balance: initialBalance, user, featuredId, paymentsEnabled }: Props) {
  const router = useRouter();
  const [ownedSet, setOwnedSet] = useState(() => new Set(owned));
  const [equipped, setEquipped] = useState<Loadout | null>(loadout);
  const [balance, setBalance] = useState(initialBalance);
  // Coins earned on this page (promo spot, promo code) arrive with router.refresh().
  useEffect(() => setBalance(initialBalance), [initialBalance]);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmItem, setConfirmItem] = useState<Cosmetic | null>(null);
  const [purchased, setPurchased] = useState<Cosmetic | null>(null);

  const byType = useMemo(() => {
    const map: Record<string, Cosmetic[]> = {};
    for (const item of cosmetics) (map[item.type] ??= []).push(item);
    for (const list of Object.values(map)) list.sort((a, b) => (a.coin_price ?? 1e9) - (b.coin_price ?? 1e9));
    return map;
  }, [cosmetics]);
  const tabs = [...TYPE_ORDER.filter((t) => byType[t]?.length), ...Object.keys(byType).filter((t) => !TYPE_ORDER.includes(t))];
  const allTabs = [...tabs, ...(packs.length > 0 ? [PACKS_TAB] : [])];
  const [tab, setTab] = useState(allTabs[0] ?? PACKS_TAB);

  const byId = useMemo(() => new Map(cosmetics.map((c) => [c.id, c])), [cosmetics]);
  const baseLook: AppliedLook = {
    frame: equipped?.avatar_frame_id ? byId.get(equipped.avatar_frame_id)?.css_value : null,
    nameColor: equipped?.name_color_id ? byId.get(equipped.name_color_id)?.css_value : null,
    flair: equipped?.flair_id ? byId.get(equipped.flair_id)?.css_value : null,
    hud: equipped?.hud_theme_id ? byId.get(equipped.hud_theme_id)?.css_value : null
  };
  const featured = featuredId != null ? byId.get(featuredId) ?? null : null;

  function stateOf(item: Cosmetic): ItemState {
    const slot = TYPE_TO_SLOT[item.type];
    if (ownedSet.has(item.id)) {
      if (!slot) return "owned";
      return equipped?.[slot] === item.id ? "equipped" : "equip";
    }
    if (item.coin_price == null) return item.money_price_uah != null ? "soon" : "unavailable";
    if (!authed) return "login";
    return balance >= item.coin_price ? "buy" : "poor";
  }

  async function buy(item: Cosmetic) {
    setBusyId(item.id);
    setError(null);
    try {
      const res = await fetch("/api/shop/buy", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ cosmetic_id: item.id })
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; coin_balance?: number };
      if (!res.ok) throw new Error(data.error ?? "Не вдалося купити");
      setOwnedSet((prev) => new Set(prev).add(item.id));
      setBalance(typeof data.coin_balance === "number" ? data.coin_balance : balance - (item.coin_price ?? 0));
      setPurchased(item);
      window.dispatchEvent(new Event("nmt-arena:summary-refresh"));
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Помилка");
      setConfirmItem(null);
    } finally {
      setBusyId(null);
    }
  }

  async function equip(item: Cosmetic, on: boolean) {
    const slot = TYPE_TO_SLOT[item.type];
    if (!slot) return;
    setBusyId(item.id);
    setError(null);
    try {
      const res = await fetch("/api/shop/equip", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ [slot]: on ? item.id : null })
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Не вдалося одягнути");
      setEquipped((prev) => ({
        avatar_frame_id: null,
        hud_theme_id: null,
        name_color_id: null,
        flair_id: null,
        updated_at: null,
        user_id: "",
        ...(prev ?? {}),
        [slot]: on ? item.id : null
      }));
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Помилка");
    } finally {
      setBusyId(null);
    }
  }

  function closeSheet() {
    setConfirmItem(null);
    setPurchased(null);
  }

  function actionButton(item: Cosmetic, size: "md" | "lg" = "md") {
    const state = stateOf(item);
    const busy = busyId === item.id;
    const base = cn("inline-flex w-full items-center justify-center gap-2 rounded-2xl px-4 font-black transition active:scale-[0.98] disabled:cursor-not-allowed", size === "lg" ? "min-h-12 text-base" : "min-h-11 text-sm");
    switch (state) {
      case "login":
        return (
          <Link href="/login?next=/shop" className={cn(base, "bg-arena-500 text-white hover:bg-arena-600")}>
            <LogIn className="size-4" aria-hidden />Увійти · ₴ {fmt(item.coin_price ?? 0)}
          </Link>
        );
      case "buy":
        return (
          <button type="button" disabled={busy} onClick={() => setConfirmItem(item)} className={cn(base, "bg-arena-500 text-white hover:bg-arena-600")}>
            <Coins className="size-4" aria-hidden />Купити · ₴ {fmt(item.coin_price ?? 0)}
          </button>
        );
      case "poor":
        return (
          <button type="button" disabled className={cn(base, "bg-inset text-subtle")} title={`Бракує ₴ ${fmt((item.coin_price ?? 0) - balance)}`}>
            <Lock className="size-4" aria-hidden />Недостатньо ₴ · {fmt(item.coin_price ?? 0)}
          </button>
        );
      case "equip":
        return (
          <button type="button" disabled={busy} onClick={() => void equip(item, true)} className={cn(base, "border-2 border-arena-500 text-accent hover:bg-accent-soft")}>
            {busy ? "…" : <><Sparkles className="size-4" aria-hidden />Одягнути</>}
          </button>
        );
      case "equipped":
        return (
          <button
            type="button"
            disabled={busy}
            onClick={() => void equip(item, false)}
            title="Натисни, щоб зняти"
            className={cn(base, "group bg-accent-soft text-accent-soft-fg")}
          >
            {busy ? "…" : (
              <>
                <Check className="size-4" aria-hidden />
                <span className="group-hover:hidden">Одягнуто</span>
                <span className="hidden group-hover:inline">Зняти</span>
              </>
            )}
          </button>
        );
      case "owned":
        return <p className={cn(base, "bg-accent-soft text-accent-soft-fg")}><Check className="size-4" aria-hidden />Вже маєш</p>;
      case "soon":
        return <p className={cn(base, "bg-inset text-subtle")}><Clock className="size-4" aria-hidden />{item.money_price_uah} грн · скоро</p>;
      default:
        return <p className={cn(base, "bg-inset text-subtle")}>Недоступно</p>;
    }
  }

  function rarityChip(item: Cosmetic) {
    const r = RARITY[rarityOf(item)];
    return <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-black uppercase tracking-wide", r.chip)}>{r.label}</span>;
  }

  const items = tab === PACKS_TAB ? [] : byType[tab] ?? [];
  const confirmAfter = confirmItem ? balance - (confirmItem.coin_price ?? 0) : 0;

  return (
    <div className="space-y-6">
      {featured && (
        <section aria-labelledby="featured-title" className={cn("relative overflow-hidden rounded-3xl border-2 bg-card", RARITY[rarityOf(featured)].ring, RARITY[rarityOf(featured)].glow)}>
          <div className={cn("h-1.5 bg-gradient-to-r", RARITY[rarityOf(featured)].stripe)} aria-hidden />
          <div className="grid gap-4 p-4 sm:p-6 md:grid-cols-[1.1fr_1fr] md:items-center">
            <ItemPreview item={featured} user={user} base={baseLook} size="lg" />
            <div>
              <p className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-black uppercase tracking-wide text-amber-800 dark:bg-amber-400/15 dark:text-amber-200">
                <Star className="size-3.5 fill-current" aria-hidden />Товар дня
              </p>
              <h2 id="featured-title" className="mt-3 text-2xl font-black sm:text-3xl">{featured.name_ua}</h2>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                {rarityChip(featured)}
                <span className="font-bold text-subtle">{TYPE_SINGULAR[featured.type] ?? featured.type}</span>
              </div>
              {featured.description_ua && <p className="mt-2 text-muted">{featured.description_ua}</p>}
              <div className="mt-4 max-w-xs">{actionButton(featured, "lg")}</div>
              <p className="mt-2 flex items-center gap-1 text-xs font-bold text-subtle"><Clock className="size-3.5" aria-hidden />Новий товар дня щоночі о 00:00</p>
            </div>
          </div>
        </section>
      )}

      <div className="sticky top-16 z-20 -mx-4 bg-canvas/90 px-4 py-2 backdrop-blur-md sm:-mx-6 sm:px-6">
        <div role="tablist" aria-label="Категорії магазину" className="scrollbar-none flex gap-2 overflow-x-auto">
          {allTabs.map((t) => {
            const active = t === tab;
            const count = t === PACKS_TAB ? packs.length : byType[t]?.length ?? 0;
            return (
              <button
                key={t}
                type="button"
                role="tab"
                id={`tab-${t}`}
                aria-selected={active}
                aria-controls="shop-panel"
                onClick={() => setTab(t)}
                className={cn(
                  "inline-flex min-h-11 shrink-0 items-center gap-2 rounded-2xl px-4 text-sm font-black transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-arena-500",
                  active ? "bg-arena-500 text-white shadow-sm" : "bg-card text-muted ring-1 ring-line hover:text-fg"
                )}
              >
                {t === PACKS_TAB ? <><Backpack className="size-4" aria-hidden />Рюкзаки ₴</> : TYPE_LABELS[t] ?? t}
                <span className={cn("rounded-full px-1.5 text-[11px]", active ? "bg-white/20" : "bg-inset")}>{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-2xl bg-danger-soft px-4 py-3 text-sm font-bold text-danger">{error}</p>
      )}

      <div id="shop-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === PACKS_TAB ? (
          <BackpackShop packs={packs} authed={authed} enabled={paymentsEnabled} />
        ) : items.length === 0 ? (
          <p className="py-10 text-center text-muted">У цій категорії поки порожньо.</p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((item) => {
              const r = RARITY[rarityOf(item)];
              const state = stateOf(item);
              return (
                <li key={item.id} className={cn("group/card flex flex-col overflow-hidden rounded-3xl border-2 bg-card transition hover:-translate-y-0.5", r.ring, r.glow)}>
                  <div className={cn("h-1.5 bg-gradient-to-r", r.stripe)} aria-hidden />
                  <div className="flex flex-1 flex-col p-3 sm:p-4">
                    <div className="relative">
                      <ItemPreview item={item} user={user} base={baseLook} />
                      {state === "equipped" && (
                        <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-arena-500 px-2 py-0.5 text-[11px] font-black text-white"><Check className="size-3" aria-hidden />На тобі</span>
                      )}
                      {item.id === featuredId && (
                        <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-black text-amber-950"><Star className="size-3 fill-current" aria-hidden />Дня</span>
                      )}
                    </div>
                    <div className="mt-3 flex items-start justify-between gap-2">
                      <h3 className="font-black leading-tight">{item.name_ua}</h3>
                      {rarityChip(item)}
                    </div>
                    {item.description_ua && <p className="mt-1 line-clamp-2 text-sm text-muted">{item.description_ua}</p>}
                    <div className="mt-auto pt-3">{actionButton(item)}</div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <BottomSheet open={Boolean(confirmItem)} onClose={closeSheet} title={purchased ? "Покупка успішна" : "Підтвердь покупку"}>
        {confirmItem && (purchased ? (
          <div className="relative text-center">
            <div className="pointer-events-none absolute inset-x-0 top-10 flex justify-center" aria-hidden>
              {Array.from({ length: 14 }).map((_, i) => (
                <span
                  key={i}
                  className="animate-confetti absolute size-2.5 rounded-sm"
                  style={{
                    background: ["#1b8a4c", "#fbbf24", "#8b5cf6", "#0ea5e9", "#f43f5e"][i % 5],
                    ["--dx" as string]: `${Math.cos((i / 14) * Math.PI * 2) * 120}px`,
                    ["--dy" as string]: `${Math.sin((i / 14) * Math.PI * 2) * 90 - 30}px`,
                    ["--rot" as string]: `${i * 47}deg`,
                    animationDelay: `${(i % 4) * 40}ms`
                  }}
                />
              ))}
            </div>
            <div className="animate-burst mx-auto grid size-20 place-items-center rounded-full bg-accent-soft">
              <ShoppingBag className="size-9 text-accent" aria-hidden />
            </div>
            <p className="mt-3 text-xl font-black">«{confirmItem.name_ua}» тепер твій!</p>
            <p className="mt-1 text-sm text-muted">Баланс: ₴ {fmt(balance)}</p>
            <div className="mt-4"><ItemPreview item={confirmItem} user={user} base={baseLook} /></div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <button type="button" onClick={closeSheet} className="arena-button-secondary">Пізніше</button>
              {TYPE_TO_SLOT[confirmItem.type] ? (
                <button
                  type="button"
                  data-autofocus
                  disabled={busyId !== null}
                  onClick={async () => {
                    await equip(confirmItem, true);
                    closeSheet();
                  }}
                  className="arena-button"
                >
                  <Sparkles className="size-5" aria-hidden />Одягнути зараз
                </button>
              ) : (
                <Link href="/inventory" className="arena-button">До інвентарю</Link>
              )}
            </div>
          </div>
        ) : (
          <div>
            <ItemPreview item={confirmItem} user={user} base={baseLook} />
            <div className="mt-4 flex items-start justify-between gap-3">
              <div>
                <p className="text-lg font-black">{confirmItem.name_ua}</p>
                <p className="text-sm font-bold text-subtle">{TYPE_SINGULAR[confirmItem.type] ?? confirmItem.type}</p>
              </div>
              {rarityChip(confirmItem)}
            </div>
            <dl className="mt-4 space-y-2 rounded-2xl bg-inset p-4 text-sm">
              <div className="flex justify-between"><dt className="text-muted">Ціна</dt><dd className="font-black text-coin">₴ {fmt(confirmItem.coin_price ?? 0)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Баланс зараз</dt><dd className="font-bold tabular-nums">₴ {fmt(balance)}</dd></div>
              <div className="flex justify-between border-t border-line pt-2"><dt className="text-muted">Після покупки</dt><dd className="font-black tabular-nums">₴ {fmt(confirmAfter)}</dd></div>
            </dl>
            <p className="mt-3 text-xs text-subtle">Косметика не впливає на XP чи рейтинг. Покупки за гривеньки не повертаються.</p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button type="button" onClick={closeSheet} className="arena-button-secondary px-3">Скасувати</button>
              <button type="button" data-autofocus disabled={busyId !== null} onClick={() => void buy(confirmItem)} className="arena-button px-3 disabled:opacity-60">
                {busyId === confirmItem.id ? "Купуємо…" : <><Coins className="size-5" aria-hidden />Купити</>}
              </button>
            </div>
          </div>
        ))}
      </BottomSheet>
    </div>
  );
}
