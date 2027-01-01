import { describe, expect, it } from "vitest";
import {
  buildContinuitySummary,
  buildMonthCalendar,
  getMonthRangeMs,
  getMonthRefFromTimestamp,
  isSameMonth,
  shiftMonth,
} from "./stamps";
import type { StampLogEntry } from "./stamps";

function atLocalDay(year: number, month1: number, day: number, hour = 12): number {
  return new Date(year, month1 - 1, day, hour, 0, 0).getTime();
}

describe("month navigation helpers", () => {
  it("getMonthRefFromTimestamp extracts 0-indexed month and year", () => {
    expect(getMonthRefFromTimestamp(atLocalDay(2026, 1, 15))).toEqual({
      year: 2026,
      month: 0,
    });
    expect(getMonthRefFromTimestamp(atLocalDay(2026, 12, 31))).toEqual({
      year: 2026,
      month: 11,
    });
  });

  it("shiftMonth handles year boundaries cleanly", () => {
    expect(shiftMonth({ year: 2026, month: 0 }, -1)).toEqual({
      year: 2025,
      month: 11,
    });
    expect(shiftMonth({ year: 2025, month: 11 }, 1)).toEqual({
      year: 2026,
      month: 0,
    });
    expect(shiftMonth({ year: 2026, month: 2 }, -4)).toEqual({
      year: 2025,
      month: 10,
    });
  });

  it("isSameMonth compares year and month", () => {
    expect(isSameMonth({ year: 2026, month: 11 }, { year: 2026, month: 11 })).toBe(true);
    expect(isSameMonth({ year: 2026, month: 11 }, { year: 2025, month: 11 })).toBe(false);
    expect(isSameMonth({ year: 2026, month: 10 }, { year: 2026, month: 11 })).toBe(false);
  });

  it("getMonthRangeMs returns local start and next-month start timestamps", () => {
    const range = getMonthRangeMs({ year: 2025, month: 11 });
    expect(range.startMs).toBe(new Date(2025, 11, 1).getTime());
    expect(range.endMs).toBe(new Date(2026, 0, 1).getTime());
  });
});

describe("buildMonthCalendar", () => {
  it("computes stamps and counts strictly for the requested past month", () => {
    const logs: StampLogEntry[] = [
      { char: "雪", reviewedAt: atLocalDay(2025, 12, 31, 23), passed: true },
      { char: "光", reviewedAt: atLocalDay(2026, 1, 2, 10), passed: true },
      { char: "明", reviewedAt: atLocalDay(2026, 1, 2, 11), passed: true },
      { char: "春", reviewedAt: atLocalDay(2026, 2, 1, 9), passed: true },
    ];
    const now = atLocalDay(2026, 5, 10);

    const jan = buildMonthCalendar(logs, 2026, 0, now, 20);
    expect(jan.year).toBe(2026);
    expect(jan.month).toBe(0);
    expect(jan.monthLabel).toBe("1月");
    expect(jan.monthStampCount).toBe(1);
    expect(jan.monthCharCount).toBe(2);
    expect(jan.monthGrid.length % 7).toBe(0);
    expect(jan.monthGrid.every((c) => !c.isFuture)).toBe(true);

    const day2 = jan.monthGrid.find((c) => c.dayNumber === 2);
    expect(day2?.stamp?.stamped).toBe(true);
    expect(day2?.stamp?.representativeChar).toBe("明");
    expect(day2?.stamp?.count).toBe(2);
  });

  it("handles leap-year February and year rollover consistently with buildContinuitySummary", () => {
    const logs: StampLogEntry[] = [
      { char: "閏", reviewedAt: atLocalDay(2024, 2, 29, 12), passed: true },
    ];
    const now = atLocalDay(2024, 2, 29, 18);

    const feb = buildMonthCalendar(logs, 2024, 1, now, 1);
    expect(feb.monthLabel).toBe("2月");
    expect(feb.monthStampCount).toBe(1);
    expect(feb.monthCharCount).toBe(1);
    expect(feb.monthGrid.some((c) => c.dayNumber === 29 && c.stamp?.stamped)).toBe(true);

    const summary = buildContinuitySummary(logs, now, 1);
    expect(summary.monthLabel).toBe(feb.monthLabel);
    expect(summary.monthStampCount).toBe(feb.monthStampCount);
    expect(summary.monthCharCount).toBe(feb.monthCharCount);
  });
});
