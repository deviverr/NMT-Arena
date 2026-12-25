"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { defaultGroupPrivacy } from "@nmt-arena/shared";

async function sendJson(url: string, body: unknown, method = "POST") {
  const res = await fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = (await res.json().catch(() => ({}))) as { error?: string; id?: string; pending?: boolean };
  if (!res.ok) throw new Error(data.error ?? "Сталася помилка");
  return data;
}

export function CreateGroupForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [groupType, setGroupType] = useState("general");
  const [privacy, setPrivacy] = useState<"public" | "private">("public");
  const [joinMode, setJoinMode] = useState<"invite_code" | "approval">("approval");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const data = await sendJson("/api/groups", { name, group_type: groupType, privacy, join_mode: joinMode });
      if (data.id) router.push(`/groups/${data.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Помилка");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="arena-card space-y-3">
      <h2 className="text-2xl font-black">Створити групу</h2>
      <p className="text-sm text-muted">Учасники однієї групи бачать школу, заклад вступу, місто й область одне одного.</p>
      <input
        className="min-h-11 w-full rounded-2xl border border-line-strong bg-card px-4"
        placeholder="Назва групи"
        value={name}
        onChange={(e) => setName(e.target.value)}
        minLength={2}
        maxLength={60}
        required
      />
      <select
        className="min-h-11 w-full rounded-2xl border border-line-strong bg-card px-4"
        value={groupType}
        onChange={(e) => {
          setGroupType(e.target.value);
          setPrivacy(defaultGroupPrivacy(e.target.value));
        }}
        aria-label="Тип групи"
      >
        <option value="general">Команда друзів</option>
        <option value="school_class">Шкільний клас</option>
        <option value="study_group">Навчальна група</option>
      </select>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-bold">
          Видимість
          <select className="min-h-11 rounded-2xl border border-line-strong bg-card px-4" value={privacy} onChange={(e) => setPrivacy(e.target.value as "public" | "private")}>
            <option value="public">Публічна</option>
            <option value="private">Приватна</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm font-bold">
          Вступ
          <select className="min-h-11 rounded-2xl border border-line-strong bg-card px-4" value={joinMode} onChange={(e) => setJoinMode(e.target.value as "invite_code" | "approval")}>
            <option value="approval">Через підтвердження</option>
            <option value="invite_code">За кодом одразу</option>
          </select>
        </label>
      </div>
      {joinMode === "invite_code" && <p className="text-sm font-bold text-amber-600 dark:text-amber-300">Кожен, хто отримає код, одразу стане учасником і побачить школу, заклад вступу, місто й область усіх у групі.</p>}
      {error && <p className="text-sm font-bold text-danger">{error}</p>}
      <button type="submit" className="arena-button" disabled={busy}>{busy ? "Створення..." : "Створити"}</button>
    </form>
  );
}

export function JoinGroupForm({ initialCode = "" }: { initialCode?: string }) {
  const router = useRouter();
  const [code, setCode] = useState(initialCode);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(initialCode ? "Код із запрошення вже вставлено." : null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const data = await sendJson("/api/groups/join", { invite_code: code });
      if (data.pending) {
        setMessage("Запит на вступ надіслано. Власник групи має його підтвердити.");
        return;
      }
      if (data.id) router.push(`/groups/${data.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Помилка");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="arena-card space-y-3">
      <h2 className="text-2xl font-black">Приєднатися за кодом</h2>
      <p className="text-sm text-muted">Учасники однієї групи бачать школу, заклад вступу, місто й область одне одного.</p>
      <input
        className="min-h-11 w-full rounded-2xl border border-line-strong bg-card px-4 uppercase"
        placeholder="Код запрошення"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        minLength={4}
        maxLength={16}
        required
      />
      {error && <p className="text-sm font-bold text-danger">{error}</p>}
      {message && <p className="text-sm font-bold text-accent">{message}</p>}
      <button type="submit" className="arena-button-secondary" disabled={busy}>{busy ? "..." : "Приєднатися"}</button>
    </form>
  );
}

export function LeaveGroupButton({ groupId }: { groupId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function leave() {
    setBusy(true);
    try {
      await sendJson(`/api/groups/${groupId}/leave`, {});
      router.push("/groups");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <button type="button" className="arena-button-secondary" onClick={leave} disabled={busy}>
      {busy ? "..." : "Вийти з групи"}
    </button>
  );
}

export function RespondGroupRequestButton({ requestId }: { requestId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function respond(action: "accept" | "decline") {
    setBusy(true);
    try {
      await fetch("/api/groups/requests", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ request_id: requestId, action })
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex gap-2">
      <button type="button" disabled={busy} onClick={() => respond("accept")} className="rounded-xl bg-arena-500 px-3 py-2 text-sm font-bold text-white">Прийняти</button>
      <button type="button" disabled={busy} onClick={() => respond("decline")} className="rounded-xl border border-line-strong px-3 py-2 text-sm font-bold">Відхилити</button>
    </div>
  );
}

/** One request to the server after a question, then the page shows the new state. */
export function GroupActionButton({ url, method = "POST", body = {}, label, question }: {
  url: string;
  method?: "POST" | "DELETE";
  body?: Record<string, string>;
  label: string;
  question: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    if (!window.confirm(question)) return;
    setBusy(true);
    setError(null);
    try {
      await sendJson(url, body, method);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Помилка");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button type="button" onClick={run} disabled={busy} className="rounded-xl border border-line-strong px-3 py-2 text-sm font-bold">{busy ? "..." : label}</button>
      {error && <span role="alert" className="text-xs font-bold text-danger">{error}</span>}
    </span>
  );
}
