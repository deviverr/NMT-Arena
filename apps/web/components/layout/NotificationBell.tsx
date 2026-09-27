"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";

type Notif = { id: string; type: string; title: string; body: string; link: string | null; is_read: boolean; created_at: string };

// Polls the notifications API for the signed-in user and shows a bell with unread count.
// Rendered only when authed (the API returns empty for anonymous, so it just stays hidden).
export function NotificationBell() {
  const [items, setItems] = useState<Notif[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [hasData, setHasData] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  async function load() {
    try {
      const res = await fetch("/api/notifications");
      const data = (await res.json()) as { items?: Notif[]; unread?: number };
      setItems(data.items ?? []);
      setUnread(data.unread ?? 0);
      setHasData((data.items?.length ?? 0) > 0 || (data.unread ?? 0) > 0);
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    void load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (next && unread > 0) {
      await fetch("/api/notifications/read", { method: "POST" });
      setUnread(0);
      setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
    }
  }

  // Hide entirely for anonymous users (no notifications ever loaded).
  if (!hasData && unread === 0 && items.length === 0) return null;

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        aria-label={unread > 0 ? `Сповіщення: ${unread} нових` : "Сповіщення"}
        onClick={toggle}
        aria-expanded={open}
        className="relative grid size-11 place-items-center rounded-2xl text-muted transition hover:bg-inset hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-arena-500"
      >
        <Bell className="size-5" aria-hidden />
        {unread > 0 && (
          <span className="absolute right-0.5 top-0.5 grid min-w-5 place-items-center rounded-full bg-red-500 px-1 text-xs font-black text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="animate-pop fixed inset-x-3 top-[4.25rem] z-50 max-h-[calc(100vh-5.5rem)] overflow-y-auto rounded-3xl border border-line bg-elevated p-2 text-fg shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:max-h-96 sm:w-80">
          {items.length === 0 ? (
            <p className="p-4 text-center text-sm text-subtle">Сповіщень немає</p>
          ) : (
            items.map((n) => {
              const inner = (
                <>
                  <p className="font-bold">{n.title}</p>
                  {n.body && <p className="text-sm text-muted">{n.body}</p>}
                </>
              );
              return n.link ? (
                <Link key={n.id} href={n.link} onClick={() => setOpen(false)} className="block rounded-xl p-3 hover:bg-inset">{inner}</Link>
              ) : (
                <div key={n.id} className="rounded-xl p-3">{inner}</div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
