import { subjects } from "@nmt-arena/shared";

/** Deterministic daily-challenge subject rotation by calendar day ("YYYY-MM-DD"). */
export function challengeSubjectFor(date: string) {
  const day = Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
  return subjects[((day % subjects.length) + subjects.length) % subjects.length]!;
}
