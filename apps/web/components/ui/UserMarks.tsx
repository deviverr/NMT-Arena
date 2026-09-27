import { formatDate, formatTimeLeft } from "@/components/ui/format";
import { cn } from "@/lib/utils";

/** Small 💚 next to a supporter's name. */
export function SupporterMark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex", className)} title="Підтримує NMT Arena" aria-label="Підтримує проєкт" role="img">
      💚
    </span>
  );
}

/** Small 🤖 next to a name in lists (active AI/cheating sanction). */
export function SanctionMark({ className }: { className?: string }) {
  return (
    <span
      className={cn("inline-flex", className)}
      title="Підозра на використання ШІ — тимчасова позначка, зникає автоматично"
      aria-label="Підозра на використання ШІ"
      role="img"
    >
      🤖
    </span>
  );
}

/**
 * Prominent badge for profiles. Has a keyboard/touch accessible tooltip
 * (details/summary) explaining that it is temporary.
 */
export function SanctionBadge({ expiresAt, kind }: { expiresAt: string | null; kind?: string | null }) {
  const label = kind === "cheating" ? "🤖 Списування підтверджено" : "🤖 Підозра на використання ШІ";
  return (
    <details className="group relative inline-block">
      <summary className="inline-flex cursor-pointer list-none items-center gap-2 rounded-full border-2 border-red-300 bg-red-50 px-3 py-1 text-sm font-black text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 dark:border-red-800 dark:bg-red-950 dark:text-red-200 [&::-webkit-details-marker]:hidden">
        {label}
        <span className="font-semibold opacity-80">· {expiresAt ? `до ${formatDate(expiresAt, true)}` : "без терміну"}</span>
      </summary>
      <div className="absolute left-0 z-30 mt-2 w-72 rounded-2xl border border-red-200 bg-card p-4 text-sm font-medium text-muted shadow-soft dark:border-red-900 dark:bg-[#1a1414]">
        Система чесної гри виявила ознаки використання ШІ або сторонньої допомоги під час тесту. Позначка тимчасова і зникне автоматично {formatTimeLeft(expiresAt)}. Результати з порушеннями не зараховуються. Якщо це помилка — оскарж рішення, написавши на{" "}
        <a className="font-bold underline" href="mailto:support@nmt-arena.fun">support@nmt-arena.fun</a>.
      </div>
    </details>
  );
}

export function SupporterBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-emerald-100 to-lime-100 px-3 py-1 text-sm font-black text-emerald-800 dark:from-emerald-950 dark:to-lime-950 dark:text-emerald-100">
      💚 Підтримує проєкт
    </span>
  );
}

export function Avatar({
  name,
  url,
  size = "md",
  supporter = false
}: {
  name: string;
  url?: string | null;
  size?: "sm" | "md" | "lg";
  supporter?: boolean;
}) {
  const sizes = { sm: "size-9 text-sm", md: "size-12 text-base", lg: "size-24 text-3xl sm:size-28 sm:text-4xl" } as const;
  const initials = name.replace(/[^\p{L}\p{N}]/gu, "").slice(0, 2).toUpperCase() || "?";
  return (
    <span
      className={cn(
        "relative grid shrink-0 place-items-center overflow-hidden rounded-full bg-arena-100 font-black text-arena-700 dark:bg-arena-900 dark:text-arena-100",
        sizes[size],
        supporter && "ring-4 ring-emerald-400 ring-offset-2 ring-offset-white dark:ring-emerald-500 dark:ring-offset-[#14201a]"
      )}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="size-full object-cover" loading="lazy" referrerPolicy="no-referrer" />
      ) : (
        <span aria-hidden>{initials}</span>
      )}
    </span>
  );
}
