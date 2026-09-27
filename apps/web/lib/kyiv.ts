// Europe/Kyiv calendar helpers (day boundaries for streaks, challenges, badges).

const TZ = "Europe/Kyiv";

const partsFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23"
});

export function kyivParts(date: Date = new Date()) {
  const parts: Record<string, number> = {};
  for (const part of partsFormatter.formatToParts(date)) {
    if (part.type !== "literal") parts[part.type] = Number(part.value);
  }
  return {
    year: parts.year ?? 1970,
    month: parts.month ?? 1,
    day: parts.day ?? 1,
    hour: (parts.hour ?? 0) % 24,
    minute: parts.minute ?? 0,
    second: parts.second ?? 0
  };
}

/** "YYYY-MM-DD" of the Kyiv calendar day containing `date`. */
export function kyivDateString(date: Date = new Date()) {
  const p = kyivParts(date);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

export function kyivHour(date: Date = new Date()) {
  return kyivParts(date).hour;
}

/** UTC offset of Kyiv at `date`, in milliseconds. */
function kyivOffsetMs(date: Date) {
  const p = kyivParts(date);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** The instant at which the Kyiv day containing `date` began. */
export function kyivDayStart(date: Date = new Date()) {
  const p = kyivParts(date);
  const midnightAsUtc = Date.UTC(p.year, p.month - 1, p.day);
  // Offset at local midnight (DST switches in Kyiv happen at 03:00/04:00, never at midnight).
  const offset = kyivOffsetMs(new Date(midnightAsUtc - kyivOffsetMs(date)));
  return new Date(midnightAsUtc - offset);
}

/** Adds whole days to a "YYYY-MM-DD" string. */
export function addDays(dateString: string, days: number) {
  const [y, m, d] = dateString.split("-").map(Number);
  const t = Date.UTC(y ?? 1970, (m ?? 1) - 1, (d ?? 1) + days);
  return new Date(t).toISOString().slice(0, 10);
}
