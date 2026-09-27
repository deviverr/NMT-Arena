import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyTelegramAdmin } from "@/lib/auth/telegram";

const schema = z.object({ initData: z.string().min(1) });

export async function POST(request: Request) {
  const body = schema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Некоректні дані Telegram" }, { status: 400 });

  const telegramUser = verifyTelegramAdmin(body.data.initData);
  if (!telegramUser) return NextResponse.json({ error: "Telegram admin не підтверджено" }, { status: 403 });

  return NextResponse.json({ ok: true, telegramUser });
}
