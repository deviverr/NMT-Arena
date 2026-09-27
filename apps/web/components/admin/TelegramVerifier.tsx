"use client";

import { useEffect, useState } from "react";

declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        initData?: string;
        ready?: () => void;
        expand?: () => void;
      };
    };
  }
}

export function TelegramVerifier() {
  const [state, setState] = useState<"checking" | "ok" | "missing" | "error">("checking");
  const [message, setMessage] = useState("Перевіряємо Telegram WebApp...");

  useEffect(() => {
    const initData = window.Telegram?.WebApp?.initData;
    window.Telegram?.WebApp?.ready?.();
    window.Telegram?.WebApp?.expand?.();
    if (!initData) {
      setState("missing");
      setMessage("Відкрийте цю сторінку як Telegram mini app, щоб пройти Telegram-перевірку.");
      return;
    }
    fetch("/api/admin/telegram/verify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ initData })
    })
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) throw new Error(data.error ?? "Telegram не підтверджено");
        setState("ok");
        setMessage("Telegram admin підтверджено.");
      })
      .catch((err) => {
        setState("error");
        setMessage(err instanceof Error ? err.message : "Telegram не підтверджено");
      });
  }, []);

  return (
    <div className={`rounded-3xl border p-5 ${state === "ok" ? "border-line-strong bg-arena-50 dark:bg-arena-950" : "border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/40"}`}>
      <p className="font-black">{message}</p>
      <p className="mt-1 text-sm text-muted">Destructive actions still require site admin cookies and the env password.</p>
    </div>
  );
}
