import { Coins, Flame, Sparkles, Zap } from "lucide-react";
import { getLevel } from "@nmt-arena/shared";
import { cn } from "@/lib/utils";
import { luminance, type Cosmetic, type ShopUser } from "@/components/shop/cosmetics";

export type AppliedLook = {
  frame?: string | null;
  nameColor?: string | null;
  flair?: string | null;
  hud?: string | null;
};

const demoUser: ShopUser = { username: "you", display_name: "Твій нік", avatar_url: null, total_xp: 900 };

/** The look after trying `item` on top of what the user already wears. */
export function lookWith(base: AppliedLook, item: Cosmetic | null): AppliedLook {
  if (!item) return base;
  const css = item.css_value;
  switch (item.type) {
    case "avatar_frame":
      return { ...base, frame: css ?? "#1b8a4c" };
    case "name_color":
      return { ...base, nameColor: css };
    case "flair":
      return { ...base, flair: css ?? "✨" };
    case "hud_theme":
      return { ...base, hud: css ?? "#1b8a4c" };
    default:
      return base;
  }
}

export function FramedAvatar({ user, frame, size = 56 }: { user: ShopUser | null; frame?: string | null; size?: number }) {
  const u = user ?? demoUser;
  const initials = (u.display_name || u.username).slice(0, 2).toUpperCase();
  return (
    <span
      className="relative grid shrink-0 place-items-center rounded-full"
      style={{ width: size, height: size, background: frame ?? "transparent", padding: frame ? Math.max(4, Math.round(size * 0.1)) : 0 }}
    >
      <span className="grid size-full place-items-center overflow-hidden rounded-full bg-arena-500 font-black text-white ring-2 ring-card" style={{ fontSize: Math.round(size * 0.34) }}>
        {u.avatar_url ? <img src={u.avatar_url} alt="" className="size-full object-cover" /> : initials}
      </span>
    </span>
  );
}

function ProfileMini({ user, look, focus }: { user: ShopUser | null; look: AppliedLook; focus: string | undefined }) {
  const u = user ?? demoUser;
  return (
    <div className="flex w-full max-w-[16rem] items-center gap-3 rounded-2xl bg-card p-3 shadow-sm ring-1 ring-line">
      <span className={cn("transition", focus === "avatar_frame" && "scale-110")}>
        <FramedAvatar user={user} frame={look.frame} size={52} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5">
          <span className={cn("truncate text-base font-black", focus === "name_color" && "text-lg")} style={look.nameColor ? { color: look.nameColor } : undefined}>
            {u.display_name || u.username}
          </span>
          {look.flair && (
            <span className={cn("shrink-0 leading-none", focus === "flair" ? "text-2xl" : "text-lg")} aria-hidden>
              {look.flair}
            </span>
          )}
        </p>
        <p className="text-xs font-bold text-subtle">Рівень {getLevel(u.total_xp)} · @{u.username}</p>
      </div>
    </div>
  );
}

function HudMini({ look }: { look: AppliedLook }) {
  const bg = look.hud ?? "#1b8a4c";
  const lum = luminance(bg);
  const light = lum !== null && lum > 0.45;
  return (
    <div
      className="w-full max-w-[16rem] overflow-hidden rounded-2xl shadow-md ring-1 ring-black/10"
      style={{ background: bg, color: light ? "#0f172a" : "#ffffff" }}
    >
      <div className="flex items-center justify-between px-3 pt-2.5 text-[11px] font-black uppercase tracking-wide opacity-80">
        <span className="flex items-center gap-1"><Zap className="size-3.5" aria-hidden />НМТ Арена HUD</span>
        <span>Тест 12/30</span>
      </div>
      <div className="px-3 pb-3 pt-2">
        <div className="h-2 overflow-hidden rounded-full" style={{ background: light ? "rgba(15,23,42,.12)" : "rgba(255,255,255,.2)" }}>
          <div className="h-full w-2/5 rounded-full bg-amber-400" />
        </div>
        <div className="mt-2 grid grid-cols-3 gap-1.5 text-xs font-black">
          <span className="rounded-lg px-1.5 py-1 text-center" style={{ background: light ? "rgba(15,23,42,.07)" : "rgba(255,255,255,.14)" }}>+40 XP</span>
          <span className="flex items-center justify-center gap-0.5 rounded-lg px-1.5 py-1" style={{ background: light ? "rgba(15,23,42,.07)" : "rgba(255,255,255,.14)" }}>
            <Coins className="size-3" aria-hidden />18
          </span>
          <span className="flex items-center justify-center gap-0.5 rounded-lg px-1.5 py-1" style={{ background: light ? "rgba(15,23,42,.07)" : "rgba(255,255,255,.14)" }}>
            <Flame className="size-3" aria-hidden />6
          </span>
        </div>
      </div>
    </div>
  );
}

// Live preview: the item applied to the viewer's own avatar / nickname / HUD.
export function ItemPreview({
  item,
  user,
  base,
  size = "md"
}: {
  item: Cosmetic;
  user: ShopUser | null;
  base: AppliedLook;
  size?: "md" | "lg";
}) {
  const look = lookWith(base, item);
  return (
    <div
      className={cn(
        "relative flex items-center justify-center overflow-hidden rounded-2xl bg-[radial-gradient(circle_at_30%_20%,rgb(var(--accent-soft))_0%,rgb(var(--inset))_60%)] p-4",
        size === "lg" ? "min-h-[11rem]" : "min-h-[8.5rem]"
      )}
    >
      {item.preview_url ? (
        <img src={item.preview_url} alt="" className="max-h-32 object-contain" />
      ) : item.type === "hud_theme" ? (
        <HudMini look={look} />
      ) : item.type === "animation" ? (
        <div className="grid place-items-center gap-2 text-center">
          <Sparkles className="size-10 animate-float text-amber-500" aria-hidden />
          <span className="text-xs font-bold text-subtle">анімація</span>
        </div>
      ) : (
        <ProfileMini user={user} look={look} focus={item.type} />
      )}
    </div>
  );
}
