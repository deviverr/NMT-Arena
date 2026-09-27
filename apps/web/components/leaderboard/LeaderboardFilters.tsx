import Link from "next/link";
import { subjects, ukrainianRegions } from "@nmt-arena/shared";

export function LeaderboardFilters({ selectedSubject }: { selectedSubject?: string }) {
  return (
    <div className="arena-card space-y-4 lg:sticky lg:top-20 lg:z-20">
      <div className="scrollbar-none -mx-5 flex gap-2 overflow-x-auto px-5 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
        <Link className="arena-button-secondary shrink-0 px-4 py-2" href="/leaderboard">Всі предмети</Link>
        {subjects.map((subject) => (
          <Link
            key={subject.slug}
            className={selectedSubject === subject.slug ? "arena-button shrink-0 px-4 py-2" : "arena-button-secondary shrink-0 px-4 py-2"}
            href={`/leaderboard/${subject.slug}`}
          >
            <span aria-hidden>{subject.icon}</span>
            {subject.nameUa}
          </Link>
        ))}
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        <select className="arena-input" aria-label="Обрати масштаб">
          <option>Країна</option>
          <option>Регіон</option>
          <option>Місто</option>
        </select>
        <select className="arena-input" aria-label="Обрати регіон">
          {ukrainianRegions.map((region) => <option key={region}>{region}</option>)}
        </select>
        <input className="arena-input" placeholder="Пошук міста" aria-label="Пошук міста" />
      </div>
    </div>
  );
}
