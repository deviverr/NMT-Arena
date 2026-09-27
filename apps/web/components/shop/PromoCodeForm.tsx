"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Ticket } from "lucide-react";

export function PromoCodeForm() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/shop/promocode/redeem", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code })
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Промокод не спрацював");
      setMessage("Промокод активовано");
      setCode("");
      window.dispatchEvent(new Event("nmt-arena:summary-refresh"));
      router.refresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Помилка");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="arena-card flex flex-col">
      <div className="flex items-start gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-accent-soft text-accent"><Ticket className="size-6" aria-hidden /></span>
        <div>
          <h2 className="text-lg font-black">Промокод</h2>
          <p className="text-sm text-muted">Є код від друзів чи з соцмереж? Активуй тут.</p>
        </div>
      </div>
      <div className="mt-auto flex flex-col gap-2 pt-4 sm:flex-row">
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="Введи код"
          aria-label="Промокод"
          autoCapitalize="characters"
          className="arena-input min-w-0 flex-1 uppercase"
          minLength={3}
          maxLength={32}
          required
        />
        <button type="submit" className="arena-button shrink-0 sm:w-auto" disabled={busy}>{busy ? "..." : "Активувати"}</button>
      </div>
      {message && <p role="status" className="mt-3 text-sm font-bold text-accent">{message}</p>}
    </form>
  );
}
