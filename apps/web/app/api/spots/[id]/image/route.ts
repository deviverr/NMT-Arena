import { z } from "zod";
import { decodeSpotImage } from "@/lib/spots";
import { getAdminUserId } from "@/lib/auth/admin";
import { createServiceSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = z.string().uuid().safeParse((await params).id);
  if (!id.success) return new Response(null, { status: 404 });

  const { data } = await createServiceSupabase().from("site_spots").select("image, is_active").eq("id", id.data).maybeSingle();
  const image = decodeSpotImage(data?.image ?? null);
  // A banner that is switched off is visible to admins only.
  if (!data || !image || (!data.is_active && !(await getAdminUserId()))) return new Response(null, { status: 404 });

  return new Response(new Uint8Array(image.bytes), {
    headers: {
      "Content-Type": image.type,
      "Content-Security-Policy": "default-src 'none'",
      // The address changes with every edit (?v=).
      "Cache-Control": data.is_active ? "public, max-age=86400" : "private, no-store"
    }
  });
}
