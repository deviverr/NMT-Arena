"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { FriendRelation } from "@/lib/friends/relation";

export function AddFriendForm({ initialUsername = "" }: { initialUsername?: string }) {
  const router = useRouter();
  const [username, setUsername] = useState(initialUsername);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/friends", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username }) });
      const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
      if (!res.ok) throw new Error(data.error ?? "Помилка");
      setMessage(data.message ?? "Запит надіслано");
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
      <h2 className="text-2xl font-black">Додати друга</h2>
      <input
        className="min-h-11 w-full rounded-2xl border border-arena-200 bg-white px-4 dark:border-arena-800 dark:bg-surface-input"
        placeholder="Нікнейм"
        value={username}
        onChange={(e) => setUsername(e.target.value)}
        minLength={3}
        maxLength={32}
        required
      />
      {error && <p className="text-sm font-bold text-red-600">{error}</p>}
      {message && <p className="text-sm font-bold text-arena-600">{message}</p>}
      <button type="submit" className="arena-button" disabled={busy}>{busy ? "..." : "Надіслати запит"}</button>
    </form>
  );
}

type Relation = FriendRelation["kind"];

async function callFriendsApi(url: string, method: "POST" | "PATCH" | "DELETE", body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string; status?: string; id?: string; message?: string };
  if (!res.ok) throw new Error(data.error ?? "Помилка");
  return data;
}

// Friendship control for a profile page. Server passes the current relation so the first
// render is already correct: Додати в друзі / Запит надіслано / Прийняти+Відхилити / Друзі+Видалити.
export function FriendshipButton({ username, relation }: { username: string; relation: FriendRelation }) {
  const router = useRouter();
  const [kind, setKind] = useState<Relation>(relation.kind);
  const [rowId, setRowId] = useState<string | null>(relation.kind === "none" ? null : relation.id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await action();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Помилка");
    } finally {
      setBusy(false);
    }
  }

  const add = () =>
    run(async () => {
      const data = await callFriendsApi("/api/friends", "POST", { username });
      setKind(data.status === "accepted" ? "friends" : "outgoing");
      setRowId(data.id ?? null);
      if (data.message) setMessage(data.message);
    });
  const respond = (action: "accept" | "decline") =>
    run(async () => {
      if (!rowId) return;
      await callFriendsApi(`/api/friends/${rowId}`, "PATCH", { action });
      setKind(action === "accept" ? "friends" : "none");
      if (action === "decline") setRowId(null);
    });
  const remove = (confirmText?: string) =>
    run(async () => {
      if (!rowId || (confirmText && !window.confirm(confirmText))) return;
      await callFriendsApi(`/api/friends/${rowId}`, "DELETE");
      setKind("none");
      setRowId(null);
    });

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap justify-end gap-2">
        {kind === "none" && (
          <button type="button" className="arena-button" onClick={add} disabled={busy}>{busy ? "..." : "Додати в друзі"}</button>
        )}
        {kind === "outgoing" && (
          <>
            <span className="rounded-2xl bg-arena-50 px-4 py-2 font-bold text-arena-600 dark:bg-arena-950">Запит надіслано</span>
            <button type="button" className="arena-button-secondary" onClick={() => remove()} disabled={busy}>Скасувати</button>
          </>
        )}
        {kind === "incoming" && (
          <>
            <button type="button" className="arena-button" onClick={() => respond("accept")} disabled={busy}>Прийняти</button>
            <button type="button" className="arena-button-secondary" onClick={() => respond("decline")} disabled={busy}>Відхилити</button>
          </>
        )}
        {kind === "friends" && (
          <>
            <span className="rounded-2xl bg-arena-50 px-4 py-2 font-bold text-arena-600 dark:bg-arena-950">Друзі ✓</span>
            <button type="button" className="arena-button-secondary" onClick={() => remove(`Видалити @${username} з друзів?`)} disabled={busy}>Видалити</button>
          </>
        )}
      </div>
      {message && <span className="text-xs font-bold text-arena-600">{message}</span>}
      {error && <span className="text-xs font-bold text-red-600">{error}</span>}
    </div>
  );
}

export function RespondButtons({ requestId }: { requestId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function respond(action: "accept" | "decline") {
    setBusy(true);
    setError(null);
    try {
      await callFriendsApi(`/api/friends/${requestId}`, "PATCH", { action });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Помилка");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex gap-2">
        <button type="button" className="arena-button px-4 py-1.5" onClick={() => respond("accept")} disabled={busy}>Прийняти</button>
        <button type="button" className="arena-button-secondary px-4 py-1.5" onClick={() => respond("decline")} disabled={busy}>Відхилити</button>
      </div>
      {error && <span className="text-xs font-bold text-red-600">{error}</span>}
    </div>
  );
}

// "Видалити" (friend) or "Скасувати" (outgoing request) on the /friends lists.
export function RemoveFriendButton({ rowId, label, confirmText }: { rowId: string; label: string; confirmText?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    setError(null);
    try {
      await callFriendsApi(`/api/friends/${rowId}`, "DELETE");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Помилка");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button type="button" className="arena-button-secondary px-4 py-1.5" onClick={remove} disabled={busy}>{busy ? "..." : label}</button>
      {error && <span className="text-xs font-bold text-red-600">{error}</span>}
    </div>
  );
}
