import { SPOT_PLACES, type SpotPlace } from "@nmt-arena/shared";
import type { ServiceClient } from "@/lib/supabase/server";

/** Pages with enough text of their own for a Google unit; the other places show only our banners. */
const GOOGLE_PLACES: readonly SpotPlace[] = ["home", "resources"];

export type Spot = { id: string; title: string; body: string; cta: string; url: string; image: string | null };
export type GoogleUnit = { client: string; slot: string; test: boolean };
export type SpotAnswer = { spot: Spot | null; google: GoogleUnit | null };

export function isSpotPlace(value: string | null): value is SpotPlace {
  return (SPOT_PLACES as readonly string[]).includes(value ?? "");
}

/** The Google unit for a place, or null when it is not set up or the place has too little text. */
export function googleUnit(place: SpotPlace, env: Record<string, string | undefined> = process.env): GoogleUnit | null {
  const client = (env.ADSENSE_CLIENT || env.NEXT_PUBLIC_ADSENSE_CLIENT || "").trim();
  const slot = (env.ADSENSE_DISPLAY_SLOT ?? "").trim();
  if (!GOOGLE_PLACES.includes(place) || !/^ca-pub-\d{10,20}$/.test(client) || !/^\d{6,20}$/.test(slot)) return null;
  return { client, slot, test: (env.ADSENSE_TEST || env.NEXT_PUBLIC_ADSENSE_TEST) === "true" };
}

export function spotImagePath(id: string, updatedAt: string) {
  return `/api/spots/${id}/image?v=${Date.parse(updatedAt)}`;
}

/** One running banner for the place; several take turns at random. */
export async function pickSpot(service: ServiceClient, place: SpotPlace, now = new Date()): Promise<Spot | null> {
  const iso = now.toISOString();
  const { data, error } = await service
    .from("site_spots")
    .select("id")
    .eq("is_active", true)
    .contains("places", [place])
    .lte("starts_at", iso)
    .or(`ends_at.is.null,ends_at.gt.${iso}`)
    .limit(50);
  if (error) throw error;
  const chosen = data[Math.floor(Math.random() * data.length)];
  if (!chosen) return null;
  const { data: row, error: rowError } = await service
    .from("site_spots")
    .select("id, title, body, cta, url, image, updated_at")
    .eq("id", chosen.id)
    .maybeSingle();
  if (rowError) throw rowError;
  if (!row) return null;
  return { id: row.id, title: row.title, body: row.body, cta: row.cta, url: row.url, image: row.image ? spotImagePath(row.id, row.updated_at) : null };
}

/** Bytes and type of a stored `data:` image, or null when it is not one of the accepted types. */
export function decodeSpotImage(value: string | null): { type: string; bytes: Buffer } | null {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(value ?? "");
  return match ? { type: match[1]!, bytes: Buffer.from(match[2]!, "base64") } : null;
}
