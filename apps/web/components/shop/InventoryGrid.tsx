"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Sparkles, Store } from "lucide-react";
import { cn } from "@/lib/utils";
import { ItemPreview, type AppliedLook } from "@/components/shop/ItemPreview";
import { RARITY, TYPE_LABELS, TYPE_ORDER, TYPE_TO_SLOT, rarityOf, type Cosmetic, type Loadout, type ShopUser } from "@/components/shop/cosmetics";

// Owned cosmetics with the same card language as the shop, plus equip / unequip.
export function InventoryGrid({ items, loadout, user }: { items: Cosmetic[]; loadout: Loadout | null; user: ShopUser | null }) {
  const router = useRouter();
  const [equipped, setEquipped] = useState<Partial<Loadout>>(loadout ?? {});
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const byId = new Map(items.map((c) => [c.id, c]));
  const css = (id: number | null | undefined) => (id ? byId.get(id)?.css_value ?? null : null);
  const base: AppliedLook = {
    frame: css(equipped.avatar_frame_id),
    nameColor: css(equipped.name_color_id),
    flair: css(equipped.flair_id),
    hud: css(equipped.hud_theme_id)
  };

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
      setEquipped((prev) => ({ ...prev, [slot]: on ? item.id : null }));
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Помилка");
    } finally {
      setBusyId(null);
    }
  }

  if (items.length === 0) {
    return (
      <div className="arena-card flex flex-col items-center gap-3 py-10 text-center">
        <Sparkles className="size-10 text-amber-500" aria-hidden />
        <p className="text-lg font-black">Колекція поки порожня</p>
        <p className="max-w-sm text-muted">Загляни в магазин — рамки, кольори ніку та теми HUD чекають.</p>
        <Link href="/shop" className="arena-button mt-2"><Store className="size-5" aria-hidden />До магазину</Link>
      </div>
    );
  }

  const sorted = [...items].sort((a, b) => TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type));

  return (
    <div className="space-y-3">
      {error && <p role="alert" className="rounded-2xl bg-danger-soft px-4 py-3 text-sm font-bold text-danger">{error}</p>}
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {sorted.map((item) => {
          const r = RARITY[rarityOf(item)];
          const slot = TYPE_TO_SLOT[item.type];
          const isOn = Boolean(slot && equipped[slot] === item.id);
          return (
            <li key={item.id} className={cn("flex flex-col overflow-hidden rounded-3xl border-2 bg-card", r.ring, r.glow)}>
              <div className={cn("h-1.5 bg-gradient-to-r", r.stripe)} aria-hidden />
              <div className="flex flex-1 flex-col p-3 sm:p-4">
                <ItemPreview item={item} user={user} base={base} />
                <div className="mt-3 flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-black leading-tight">{item.name_ua}</h3>
                    <p className="text-xs font-bold text-subtle">{TYPE_LABELS[item.type] ?? item.type}</p>
                  </div>
                  <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-black uppercase", r.chip)}>{r.label}</span>
                </div>
                <div className="mt-auto pt-3">
                  {slot ? (
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void equip(item, !isOn)}
                      className={cn(
                        "inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-black transition disabled:opacity-60",
                        isOn ? "bg-accent-soft text-accent-soft-fg" : "border-2 border-arena-500 text-accent hover:bg-accent-soft"
                      )}
                    >
                      {busyId === item.id ? "…" : isOn ? <><Check className="size-4" aria-hidden />Одягнуто · зняти</> : <><Sparkles className="size-4" aria-hidden />Одягнути</>}
                    </button>
                  ) : (
                    <p className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-accent-soft text-sm font-black text-accent-soft-fg"><Check className="size-4" aria-hidden />У колекції</p>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
