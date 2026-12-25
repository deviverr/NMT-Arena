"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ukrainianRegions } from "@nmt-arena/shared";

export type ProfileEditInitial = {
  display_name: string | null;
  bio: string | null;
  school: string | null;
  college: string | null;
  city: string | null;
  region: string | null;
  discord_username: string | null;
  instagram_handle: string | null;
  telegram_handle: string | null;
  avatar_url: string | null;
};

const fields: { name: keyof ProfileEditInitial; label: string; type?: string; maxLength?: number }[] = [
  { name: "display_name", label: "Ім'я для показу", maxLength: 60 },
  { name: "school", label: "Школа", maxLength: 120 },
  { name: "college", label: "Коледж/виш", maxLength: 120 },
  { name: "city", label: "Місто", maxLength: 120 },
  { name: "discord_username", label: "Discord", maxLength: 64 },
  { name: "instagram_handle", label: "Instagram", maxLength: 64 },
  { name: "telegram_handle", label: "Telegram", maxLength: 64 }
];

// Resize an uploaded image to a centered square (max 256px) JPEG data URL, client-side.
function resizeToDataUrl(file: File, size = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const min = Math.min(img.width, img.height);
      const sx = (img.width - min) / 2;
      const sy = (img.height - min) / 2;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("no canvas"));
      ctx.drawImage(img, sx, sy, min, min, 0, 0, size, size);
      resolve(canvas.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = () => reject(new Error("bad image"));
    img.src = URL.createObjectURL(file);
  });
}

export function ProfileEditForm({ initial, username }: { initial: ProfileEditInitial; username: string }) {
  const router = useRouter();
  const [values, setValues] = useState<ProfileEditInitial>(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [avatarBusy, setAvatarBusy] = useState(false);

  function update(name: keyof ProfileEditInitial, value: string) {
    setValues((prev) => ({ ...prev, [name]: value }));
  }

  async function uploadAvatar(file: File) {
    setAvatarBusy(true);
    setError(null);
    try {
      const dataUrl = await resizeToDataUrl(file);
      const res = await fetch("/api/profile/avatar", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ data_url: dataUrl }) });
      const data = (await res.json().catch(() => ({}))) as { avatar_url?: string; error?: string };
      if (!res.ok || !data.avatar_url) throw new Error(data.error ?? "Помилка завантаження");
      setValues((prev) => ({ ...prev, avatar_url: data.avatar_url! }));
      window.dispatchEvent(new Event("nmt-arena:summary-refresh"));
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Помилка");
    } finally {
      setAvatarBusy(false);
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const payload = Object.fromEntries(
      Object.entries(values)
        .filter(([k]) => k !== "avatar_url") // avatar is saved via the dedicated upload endpoint
        .map(([k, v]) => [k, typeof v === "string" && v.trim() === "" ? null : v])
    );
    try {
      const res = await fetch("/api/profile", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Помилка");
      window.dispatchEvent(new Event("nmt-arena:summary-refresh"));
      router.push(`/profile/${username}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Помилка");
    } finally {
      setBusy(false);
    }
  }

  const inputClass = "min-h-11 w-full rounded-2xl border border-line-strong bg-card px-4";

  return (
    <form onSubmit={submit} className="arena-card space-y-4">
      <h1 className="text-3xl font-black">Редагувати профіль</h1>

      <div className="flex items-center gap-4">
        <span className="grid size-20 place-items-center overflow-hidden rounded-3xl bg-arena-500 text-2xl font-black text-white">
          {values.avatar_url ? <img src={values.avatar_url} alt="" className="size-20 object-cover" /> : username.slice(0, 2).toUpperCase()}
        </span>
        <label className="cursor-pointer">
          <span className="arena-button-secondary inline-flex">{avatarBusy ? "Завантаження..." : "Завантажити аватар"}</span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            disabled={avatarBusy}
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadAvatar(f); }}
          />
        </label>
      </div>

      <label className="block space-y-1">
        <span className="text-sm font-bold">Про себе</span>
        <textarea
          className={`${inputClass} min-h-24 py-2`}
          maxLength={240}
          value={values.bio ?? ""}
          onChange={(e) => update("bio", e.target.value)}
        />
      </label>

      <label className="block space-y-1">
        <span className="text-sm font-bold">Регіон</span>
        <select className={inputClass} value={values.region ?? ""} onChange={(e) => update("region", e.target.value)}>
          <option value="">- не вказано -</option>
          {ukrainianRegions.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
      </label>

      <p className="text-sm text-muted">Область, школу, заклад вступу й місто бачать лише учасники твоїх груп.</p>
      {fields.map((f) => (
        <label key={f.name} className="block space-y-1">
          <span className="text-sm font-bold">{f.label}</span>
          <input
            className={inputClass}
            type={f.type ?? "text"}
            maxLength={f.maxLength}
            value={(values[f.name] as string | null) ?? ""}
            onChange={(e) => update(f.name, e.target.value)}
          />
        </label>
      ))}

      {error && <p className="text-sm font-bold text-danger">{error}</p>}
      <button type="submit" className="arena-button" disabled={busy}>{busy ? "Збереження..." : "Зберегти"}</button>
    </form>
  );
}
