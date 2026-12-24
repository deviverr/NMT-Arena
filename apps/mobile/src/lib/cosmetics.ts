import type { Database } from "@nmt-arena/supabase";

export type Cosmetic = Database["public"]["Tables"]["cosmetics"]["Row"];
export type Loadout = Database["public"]["Tables"]["profile_loadout"]["Row"];
export type CoinPack = Database["public"]["Tables"]["coin_packs"]["Row"];
export type LoadoutSlot = "avatar_frame_id" | "hud_theme_id" | "name_color_id" | "flair_id";

// Same labels / order / slots as the website shop (apps/web/components/shop/cosmetics.ts).
export const TYPE_LABELS: Record<string, string> = {
  avatar_frame: "Рамки",
  hud_theme: "Теми HUD",
  name_color: "Кольори ніку",
  flair: "Значки",
  animation: "Анімації"
};
export const TYPE_ORDER = ["avatar_frame", "hud_theme", "name_color", "flair", "animation"];
export const TYPE_TO_SLOT: Record<string, LoadoutSlot> = {
  avatar_frame: "avatar_frame_id",
  hud_theme: "hud_theme_id",
  name_color: "name_color_id",
  flair: "flair_id"
};
export const RARITY_LABEL: Record<string, string> = { common: "Звичайний", rare: "Рідкісний", epic: "Епічний", legendary: "Легендарний" };
export const RARITY_COLOR: Record<string, string> = { common: "#94A3B8", rare: "#0EA5E9", epic: "#8B5CF6", legendary: "#F59E0B" };

/** A native colour for a cosmetic's css_value (first colour of a gradient), or null. */
export function swatch(css: string | null | undefined): string | null {
  if (!css) return null;
  const m = css.match(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)/i);
  return m ? m[0] : null;
}
