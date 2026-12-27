"use client";

import { useEffect, useState } from "react";
import { Megaphone } from "lucide-react";
import { SPOT_PLACES, type SpotPlace } from "@nmt-arena/shared";
import { SpotCard } from "@/components/spots/SpotCard";

type Item = {
  id: string;
  title: string;
  body: string;
  cta: string;
  url: string;
  image: string | null;
  places: SpotPlace[];
  is_active: boolean;
  starts_at: string;
  ends_at: string | null;
};

const PLACE_UA: Record<SpotPlace, string> = { home: "Головна (гості)", resources: "Ресурси", leaderboard: "Лідерборд", stats: "Статистика" };
const FIELD = "min-h-11 w-full rounded-2xl border border-line-strong px-4 dark:bg-surface-input";
const MAX_IMAGE = 400_000;

/** `datetime-local` works in the admin's own time zone. */
function localInput(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function emptyForm() {
  return {
    id: undefined as string | undefined,
    title: "",
    body: "",
    cta: "",
    url: "",
    /** undefined = keep the stored image. */
    image: null as string | null | undefined,
    preview: null as string | null,
    places: [...SPOT_PLACES] as SpotPlace[],
    is_active: true,
    starts_at: localInput(new Date().toISOString()),
    ends_at: ""
  };
}

/** Shrinks an image to at most 800 px a side and as much as the size limit needs. */
async function shrink(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 800 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of [0.85, 0.7, 0.5]) {
    // Safari has no WebP encoder and gives PNG here, which can be too big.
    for (const type of ["image/webp", "image/jpeg"]) {
      const url = canvas.toDataURL(type, quality);
      if (url.startsWith(`data:${type}`) && url.length <= MAX_IMAGE) return url;
    }
  }
  throw new Error("Зображення завелике");
}

function stateOf(item: Item) {
  if (!item.is_active) return "вимкнений";
  if (Date.parse(item.starts_at) > Date.now()) return "ще не почався";
  if (item.ends_at && Date.parse(item.ends_at) <= Date.now()) return "завершився";
  return "показується";
}

export function SpotManager() {
  const [items, setItems] = useState<Item[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function call(method: "GET" | "POST" | "PATCH", body?: unknown) {
    const initData = window.Telegram?.WebApp?.initData;
    const res = await fetch("/api/admin/spots", {
      method,
      headers: { "content-type": "application/json", ...(initData ? { "x-telegram-init-data": initData } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
    const data = (await res.json().catch(() => ({}))) as { spots?: Item[]; error?: string };
    if (!res.ok) throw new Error(data.error ?? "Помилка");
    return data;
  }

  async function load() {
    setItems((await call("GET")).spots ?? []);
  }

  async function run(action: () => Promise<string>) {
    setBusy(true);
    setMessage(null);
    try {
      setMessage(await action());
      await load();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Помилка");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    void load().catch((err) => setMessage(err instanceof Error ? err.message : "Помилка"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function save(event: React.FormEvent) {
    event.preventDefault();
    void run(async () => {
      const { preview: _preview, ...values } = form;
      await call("POST", {
        ...values,
        starts_at: new Date(form.starts_at || Date.now()).toISOString(),
        ends_at: form.ends_at ? new Date(form.ends_at).toISOString() : null
      });
      setForm(emptyForm());
      return "Банер збережено. На сторінках зміни видно за хвилину.";
    });
  }

  async function pickImage(file: File | undefined) {
    if (!file) return;
    try {
      const image = await shrink(file);
      setForm((f) => ({ ...f, image, preview: image }));
    } catch (err) {
      setMessage(err instanceof Error && err.message === "Зображення завелике" ? err.message : "Не вдалося прочитати зображення");
    }
  }

  return (
    <section className="arena-card">
      <div className="flex items-center gap-2">
        <Megaphone className="size-5 text-accent" aria-hidden />
        <h2 className="text-2xl font-black">Банери</h2>
      </div>
      <p className="mt-1 text-sm text-muted">
        Свій банер показується першим. Якщо його немає, на головній і в «Ресурсах» з’являється реклама Google (коли задано номер блока). Не став рекламу, недоречну для школярів.
      </p>

      <form onSubmit={save} className="mt-4 grid gap-3 md:grid-cols-2">
        <input className={FIELD} aria-label="Заголовок" placeholder="Заголовок" maxLength={80} required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        <input className={FIELD} aria-label="Посилання" placeholder="Посилання: https://… або /install" maxLength={500} required value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} />
        <input className={FIELD} aria-label="Текст" placeholder="Текст" maxLength={200} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
        <input className={FIELD} aria-label="Напис на кнопці" placeholder="Напис на кнопці (Докладніше)" maxLength={30} value={form.cta} onChange={(e) => setForm({ ...form, cta: e.target.value })} />
        <label className="text-sm font-bold">
          Початок
          <input className={`${FIELD} mt-1 font-normal`} type="datetime-local" required value={form.starts_at} onChange={(e) => setForm({ ...form, starts_at: e.target.value })} />
        </label>
        <label className="text-sm font-bold">
          Кінець (порожньо — без кінця)
          <input className={`${FIELD} mt-1 font-normal`} type="datetime-local" value={form.ends_at} onChange={(e) => setForm({ ...form, ends_at: e.target.value })} />
        </label>
        <label className="text-sm font-bold">
          Зображення
          <input
            className="mt-1 block w-full text-sm font-normal"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              void pickImage(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          {form.preview && (
            <button type="button" className="mt-1 text-xs text-accent underline" onClick={() => setForm({ ...form, image: null, preview: null })}>
              Прибрати зображення
            </button>
          )}
        </label>
        <fieldset className="text-sm">
          <legend className="font-bold">Де показувати</legend>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
            {SPOT_PLACES.map((place) => (
              <label key={place} className="flex min-h-8 items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.places.includes(place)}
                  onChange={(e) => setForm({ ...form, places: e.target.checked ? [...form.places, place] : form.places.filter((p) => p !== place) })}
                />
                {PLACE_UA[place]}
              </label>
            ))}
            <label className="flex min-h-8 items-center gap-2 font-bold">
              <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
              Увімкнений
            </label>
          </div>
        </fieldset>
        <div className="flex flex-wrap gap-2 md:col-span-2">
          <button type="submit" className="arena-button" disabled={busy}>{form.id ? "Зберегти зміни" : "Додати банер"}</button>
          {form.id && <button type="button" className="arena-button-secondary" onClick={() => setForm(emptyForm())}>Скасувати</button>}
        </div>
      </form>
      {message && <p role="status" className="mt-3 text-sm font-bold text-accent">{message}</p>}

      {form.title && form.url && (
        <div className="mt-4">
          <p className="mb-2 text-sm font-bold">Попередній перегляд</p>
          <SpotCard spot={{ title: form.title, body: form.body, cta: form.cta, url: form.url, image: form.preview }} />
        </div>
      )}

      <ul className="mt-4 divide-y divide-line">
        {items.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="break-words font-bold">{item.title} · <span className="font-normal text-muted">{stateOf(item)}</span></p>
              <p className="break-all text-xs text-subtle">
                {item.url} · {item.places.map((p) => PLACE_UA[p]).join(", ")}
                {item.ends_at ? ` · до ${new Date(item.ends_at).toLocaleString("uk-UA")}` : ""}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                className="arena-button-secondary text-sm"
                onClick={() => setForm({ ...item, image: undefined, preview: item.image, starts_at: localInput(item.starts_at), ends_at: localInput(item.ends_at) })}
              >
                Змінити
              </button>
              <button
                type="button"
                className="arena-button-secondary text-sm"
                disabled={busy}
                onClick={() => void run(async () => {
                  await call("PATCH", { id: item.id, is_active: !item.is_active });
                  return item.is_active ? "Банер вимкнено. Зі сторінок він зникне за хвилину." : "Банер увімкнено.";
                })}
              >
                {item.is_active ? "Вимкнути" : "Увімкнути"}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
