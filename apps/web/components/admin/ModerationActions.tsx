"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function ModerationActions({ sessionId, userId, banned }: { sessionId: string; userId: string; banned: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function act(action: "clear_flag" | "ban" | "unban") {
    setBusy(true);
    try {
      await fetch("/api/admin/moderate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action, session_id: sessionId, user_id: userId })
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex gap-2">
      <button type="button" disabled={busy} onClick={() => act("clear_flag")} className="arena-button text-sm">Зняти прапор</button>
      {banned ? (
        <button type="button" disabled={busy} onClick={() => act("unban")} className="rounded-2xl border border-line-strong px-3 py-2 text-sm font-bold">Розблокувати</button>
      ) : (
        <button type="button" disabled={busy} onClick={() => act("ban")} className="rounded-2xl bg-red-600 px-3 py-2 text-sm font-bold text-white">Заблокувати</button>
      )}
    </div>
  );
}
