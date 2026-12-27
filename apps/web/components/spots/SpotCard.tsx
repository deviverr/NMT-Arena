import type { Spot } from "@/lib/spots";

/** One of our own banners. Nothing is counted and no cookies are set. */
export function SpotCard({ spot, className }: { spot: Omit<Spot, "id">; className?: string }) {
  const external = !spot.url.startsWith("/");
  return (
    <aside aria-label="Реклама" className={className}>
      <a
        href={spot.url}
        {...(external ? { target: "_blank", rel: "sponsored noopener noreferrer" } : {})}
        className="flex flex-col gap-4 rounded-3xl border border-line bg-card p-4 shadow-sm transition hover:border-line-strong sm:flex-row sm:items-center"
      >
        {spot.image && (
          // eslint-disable-next-line @next/next/no-img-element -- already resized, served by our own route
          <img src={spot.image} alt="" loading="lazy" className="max-h-48 w-full rounded-2xl object-contain sm:h-28 sm:w-52 sm:shrink-0" />
        )}
        <span className="min-w-0 flex-1">
          <span className="block text-xs text-subtle">Реклама</span>
          <span className="mt-1 block break-words text-lg font-black text-fg">{spot.title}</span>
          {spot.body && <span className="mt-1 block break-words text-sm text-muted">{spot.body}</span>}
        </span>
        <span className="arena-button-secondary shrink-0 text-sm">{spot.cta || "Докладніше"}</span>
      </a>
    </aside>
  );
}
