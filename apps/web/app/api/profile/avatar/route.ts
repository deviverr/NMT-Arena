import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabase } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";

// Accepts a small, client-resized image as a data URL and stores it on the profile.
// Avoids needing a separate object-storage service; the client caps dimensions so the
// payload stays tiny (~<100KB). Validated to be an image data URL within the size cap.
const MAX_LEN = 200_000; // ~200KB of base64
const avatarSchema = z.object({
  data_url: z.string().regex(/^data:image\/(png|jpeg|webp);base64,/).max(MAX_LEN)
});

export async function POST(request: Request) {
  const supabase = createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Потрібна авторизація" }, { status: 401 });

  if (!rateLimit(`profile:avatar:${auth.user.id}`, 10, 60).ok) {
    return NextResponse.json({ error: "Забагато запитів" }, { status: 429 });
  }

  const body = avatarSchema.safeParse(await request.json().catch(() => ({})));
  if (!body.success) return NextResponse.json({ error: "Некоректне зображення (макс. ~200KB, png/jpeg/webp)" }, { status: 400 });

  const { error } = await supabase
    .from("profiles")
    .update({ avatar_url: body.data.data_url, updated_at: new Date().toISOString() })
    .eq("id", auth.user.id);
  if (error) return NextResponse.json({ error: "Не вдалося зберегти аватар" }, { status: 400 });

  return NextResponse.json({ ok: true, avatar_url: body.data.data_url });
}
