import type { Database } from "@nmt-arena/supabase";

export type Cosmetic = Database["public"]["Tables"]["cosmetics"]["Row"];
export type Loadout = Database["public"]["Tables"]["profile_loadout"]["Row"];
export type CoinPack = Database["public"]["Tables"]["coin_packs"]["Row"];
export type LoadoutSlot = "avatar_frame_id" | "hud_theme_id" | "name_color_id" | "flair_id";

export type ShopUser = {
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  total_xp: number;
};

export const TYPE_LABELS: Record<string, string> = {
  avatar_frame: "Рамки аватара",
  hud_theme: "Теми HUD",
  name_color: "Кольори ніку",
  flair: "Значки",
  animation: "Анімації"
};

export const TYPE_SINGULAR: Record<string, string> = {
  avatar_frame: "Рамка аватара",
  hud_theme: "Тема HUD",
  name_color: "Колір ніку",
  flair: "Значок профілю",
  animation: "Анімація"
};

export const TYPE_ORDER = ["avatar_frame", "hud_theme", "name_color", "flair", "animation"];

export const TYPE_TO_SLOT: Record<string, LoadoutSlot> = {
  avatar_frame: "avatar_frame_id",
  hud_theme: "hud_theme_id",
  name_color: "name_color_id",
  flair: "flair_id"
};

export type Rarity = "common" | "rare" | "epic" | "legendary";

export const RARITY: Record<Rarity, { label: string; chip: string; ring: string; glow: string; stripe: string }> = {
  common: {
    label: "Звичайний",
    chip: "bg-slate-100 text-slate-700 dark:bg-slate-400/15 dark:text-slate-200",
    ring: "border-line",
    glow: "",
    stripe: "from-slate-300 to-slate-400 dark:from-slate-500 dark:to-slate-600"
  },
  rare: {
    label: "Рідкісний",
    chip: "bg-sky-100 text-sky-800 dark:bg-sky-400/15 dark:text-sky-200",
    ring: "border-sky-300 dark:border-sky-500/40",
    glow: "",
    stripe: "from-sky-400 to-blue-500"
  },
  epic: {
    label: "Епічний",
    chip: "bg-violet-100 text-violet-800 dark:bg-violet-400/15 dark:text-violet-200",
    ring: "border-violet-300 dark:border-violet-500/40",
    glow: "shadow-[0_0_24px_-6px_rgba(139,92,246,0.45)]",
    stripe: "from-violet-500 to-fuchsia-500"
  },
  legendary: {
    label: "Легендарний",
    chip: "bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-200",
    ring: "border-amber-300 dark:border-amber-400/50",
    glow: "shadow-[0_0_28px_-6px_rgba(251,191,36,0.55)]",
    stripe: "from-amber-300 via-yellow-400 to-orange-500"
  }
};

export function rarityOf(item: Pick<Cosmetic, "rarity">): Rarity {
  return (["common", "rare", "epic", "legendary"] as const).includes(item.rarity as Rarity) ? (item.rarity as Rarity) : "common";
}

/** Relative luminance of a #rgb/#rrggbb colour (0..1), or null for gradients/unknown values. */
export function luminance(css: string | null | undefined): number | null {
  if (!css) return null;
  const m = css.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return null;
  let hex = m[1]!;
  if (hex.length === 3) hex = hex.split("").map((c) => c + c).join("");
  const [r, g, b] = [0, 2, 4].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** Deterministic "item of the day" for a Kyiv calendar date. */
export function pickDaily<T>(items: T[], dateKey: string): T | null {
  if (items.length === 0) return null;
  let hash = 0;
  for (const ch of dateKey) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return items[hash % items.length] ?? null;
}
