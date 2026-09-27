import { describe, expect, it } from "vitest";
import { addDays, kyivDateString, kyivDayStart, kyivHour } from "@/lib/kyiv";
import { isLateNight } from "@/lib/badges";

describe("kyiv time", () => {
  it("summer (UTC+3)", () => {
    const d = new Date("2026-07-01T21:30:00Z"); // 00:30 Kyiv next day
    expect(kyivDateString(d)).toBe("2026-07-02");
    expect(kyivHour(d)).toBe(0);
    expect(kyivDayStart(d).toISOString()).toBe("2026-07-01T21:00:00.000Z");
    expect(isLateNight(d)).toBe(true);
  });
  it("winter (UTC+2)", () => {
    const d = new Date("2026-01-15T10:00:00Z");
    expect(kyivDateString(d)).toBe("2026-01-15");
    expect(kyivHour(d)).toBe(12);
    expect(kyivDayStart(d).toISOString()).toBe("2026-01-14T22:00:00.000Z");
    expect(isLateNight(d)).toBe(false);
  });
  it("addDays", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});
