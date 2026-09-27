import Script from "next/script";
import { Smartphone } from "lucide-react";
import { TelegramVerifier } from "@/components/admin/TelegramVerifier";
import { ReleaseResetActions } from "@/components/admin/ReleaseResetActions";
import { PromoCodeManager } from "@/components/admin/PromoCodeManager";
import { SeasonManager } from "@/components/admin/SeasonManager";

export const dynamic = "force-dynamic";

export default async function TelegramAdminPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
      <Script src="https://telegram.org/js/telegram-web-app.js" strategy="beforeInteractive" />
      <div className="arena-card bg-gradient-to-br from-card via-arena-50 to-sky-50 dark:via-[#13251b] dark:to-[#101a24]">
        <div className="flex items-center gap-3">
          <div className="grid size-12 place-items-center rounded-2xl bg-arena-500 text-white">
            <Smartphone className="size-6" />
          </div>
          <div>
            <h1 className="text-3xl font-black">Telegram admin</h1>
            <p className="text-muted">Потрібні Telegram allowlist, сайт-адмін і destructive password.</p>
          </div>
        </div>
      </div>
      <TelegramVerifier />
      <PromoCodeManager />
      <SeasonManager />
      <ReleaseResetActions telegramMode />
    </div>
  );
}
