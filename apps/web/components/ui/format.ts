const KYIV = "Europe/Kyiv";

export function formatNumber(value: number | null | undefined) {
  return new Intl.NumberFormat("uk-UA").format(Number(value ?? 0));
}

export function formatDate(value: string | null | undefined, withTime = false) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("uk-UA", {
    timeZone: KYIV,
    day: "numeric",
    month: "long",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {})
  }).format(d);
}

export function formatDateTimeShort(value: string | null | undefined) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("uk-UA", { timeZone: KYIV, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(d);
}

export function formatDuration(seconds: number | null | undefined) {
  const s = Math.max(0, Math.round(Number(seconds ?? 0)));
  const m = Math.floor(s / 60);
  if (m === 0) return `${s} с`;
  if (m < 60) return `${m} хв`;
  return `${Math.floor(m / 60)} год ${m % 60} хв`;
}

/** "через 2 год", "через 3 дні" — used for sanction expiry. */
export function formatTimeLeft(until: string | null | undefined) {
  if (!until) return "без терміну";
  const ms = new Date(until).getTime() - Date.now();
  if (ms <= 0) return "щойно";
  const hours = Math.ceil(ms / 3_600_000);
  if (hours < 24) return `через ${hours} ${plural(hours, "годину", "години", "годин")}`;
  const days = Math.ceil(hours / 24);
  return `через ${days} ${plural(days, "день", "дні", "днів")}`;
}

export function plural(n: number, one: string, few: string, many: string) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

export function testsLabel(n: number) {
  return `${formatNumber(n)} ${plural(n, "тест", "тести", "тестів")}`;
}

export function membersLabel(n: number) {
  return `${formatNumber(n)} ${plural(n, "учасник", "учасники", "учасників")}`;
}
