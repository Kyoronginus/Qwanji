import { describe, expect, it } from "vitest";
import { buildContinuitySummary } from "../stamps";
import type { StampLogEntry } from "../stamps";

function atLocalDay(year: number, month1: number, day: number, hour = 12): number {
  return new Date(year, month1 - 1, day, hour, 0, 0).getTime();
}

describe("buildContinuitySummary", () => {
  it("履歴が0件の初回状態では連続0日・10日分スロットが返る", () => {
    const now = atLocalDay(2026, 12, 27);
    const summary = buildContinuitySummary([], now, 20);

    expect(summary.streakDays).toBe(0);
    expect(summary.todayCount).toBe(0);
    expect(summary.todayStamped).toBe(false);
    expect(summary.recent10Days).toHaveLength(10);
    expect(summary.recent10Days[9].isToday).toBe(true);
    expect(summary.monthLabel).toBe("12月");
  });

  it("昨日まで連続していて今日まだ0字でも連続日数が維持される", () => {
    const logs: StampLogEntry[] = [
      { char: "案", reviewedAt: atLocalDay(2026, 12, 25), passed: true },
      { char: "議", reviewedAt: atLocalDay(2026, 12, 26), passed: true },
    ];
    const now = atLocalDay(2026, 12, 27);
    const summary = buildContinuitySummary(logs, now, 20);

    expect(summary.streakDays).toBe(2);
    expect(summary.todayCount).toBe(0);
    expect(summary.recent10Days[8].representativeChar).toBe("議");
    expect(summary.recent10Days[8].stamped).toBe(true);
    expect(summary.recent10Days[9].stamped).toBe(false);
  });

  it("今日の目標文字数に達すると当日も押印済みになり、25字以上は集中日(peak)になる", () => {
    const logs: StampLogEntry[] = [];
    for (let i = 0; i < 25; i++) {
      logs.push({ char: "議", reviewedAt: atLocalDay(2026, 12, 26, 10) + i * 1000, passed: true });
    }
    for (let i = 0; i < 20; i++) {
      logs.push({ char: "修", reviewedAt: atLocalDay(2026, 12, 27, 10) + i * 1000, passed: true });
    }

    const summary = buildContinuitySummary(logs, atLocalDay(2026, 12, 27, 20), 20);

    expect(summary.streakDays).toBe(2);
    expect(summary.todayStamped).toBe(true);
    expect(summary.todayChar).toBe("修");
    expect(summary.recent10Days[8].peak).toBe(true);
    expect(summary.recent10Days[9].stamped).toBe(true);
    expect(summary.monthStampCount).toBe(2);
    expect(summary.monthCharCount).toBe(45);
  });
});
