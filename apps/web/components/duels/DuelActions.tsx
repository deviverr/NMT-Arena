"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { subjects } from "@nmt-arena/shared";

export function CreateDuelForm({ initialOpponent = "" }: { initialOpponent?: string }) {
  const router = useRouter();
  const [username, setUsername] = useState(initialOpponent);
  const [subjectSlug, setSubjectSlug] = useState(subjects[0].slug);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/duels", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ opponent_username: username, subject_slug: subjectSlug })
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Помилка");
      setMessage("Виклик надіслано");
      setUsername("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Помилка");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="arena-card space-y-3">
      <h2 className="text-2xl font-black">Новий виклик</h2>
      <input
        className="min-h-11 w-full rounded-2xl border border-line-strong bg-card px-4"
        placeholder="Нікнейм суперника"
        value={username}
        onChange={(e) => setUsername(e.target.value)}
        minLength={3}
        maxLength={32}
        required
      />
      <select
        className="min-h-11 w-full rounded-2xl border border-line-strong bg-card px-4"
        value={subjectSlug}
        onChange={(e) => setSubjectSlug(e.target.value as typeof subjectSlug)}
      >
        {subjects.map((s) => (
          <option key={s.slug} value={s.slug}>{s.icon} {s.nameUa}</option>
        ))}
      </select>
      {error && <p className="text-sm font-bold text-danger">{error}</p>}
      {message && <p className="text-sm font-bold text-accent">{message}</p>}
      <button type="submit" className="arena-button" disabled={busy}>{busy ? "..." : "Викликати на дуель"}</button>
    </form>
  );
}

export function RespondDuelButtons({ duelId }: { duelId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function respond(action: "accept" | "decline") {
    setBusy(true);
    try {
      await fetch(`/api/duels/${duelId}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ action }) });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex gap-2">
      <button type="button" disabled={busy} onClick={() => respond("accept")} className="arena-button text-sm">Прийняти</button>
      <button type="button" disabled={busy} onClick={() => respond("decline")} className="rounded-2xl border border-line-strong px-3 py-2 text-sm font-bold">Відхилити</button>
    </div>
  );
}
