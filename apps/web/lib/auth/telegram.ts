import crypto from "node:crypto";
import { getServerEnv } from "@/lib/env";

export type TelegramAdmin = {
  id: string;
  username?: string;
  first_name?: string;
  last_name?: string;
};

export function verifyTelegramAdmin(initData: string): TelegramAdmin | null {
  const { telegramBotToken, telegramAdminIds } = getServerEnv();
  if (!telegramBotToken || telegramAdminIds.length === 0 || !initData || initData.length > 8192) return null;

  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash || !/^[0-9a-f]{64}$/i.test(hash)) return null;
  params.delete("hash");

  const dataCheckString = Array.from(params.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
  const secret = crypto.createHmac("sha256", "WebAppData").update(telegramBotToken).digest();
  const calculated = crypto.createHmac("sha256", secret).update(dataCheckString).digest("hex");
  const expected = Buffer.from(calculated, "hex");
  const provided = Buffer.from(hash, "hex");
  // timingSafeEqual throws on length mismatch; the regex above guarantees 32 bytes, keep the check anyway.
  if (expected.length !== provided.length || !crypto.timingSafeEqual(expected, provided)) return null;

  const authDate = Number(params.get("auth_date") ?? 0);
  if (!Number.isFinite(authDate) || Date.now() / 1000 - authDate > 86_400) return null;

  try {
    const user = JSON.parse(params.get("user") ?? "{}") as TelegramAdmin;
    const id = String(user.id ?? "");
    return telegramAdminIds.includes(id) ? { ...user, id } : null;
  } catch {
    return null;
  }
}
