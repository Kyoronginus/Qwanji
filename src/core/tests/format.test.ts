import { describe, expect, it } from "vitest";
import {
  formatCardState,
  formatGradeLabel,
  formatRelativeDue,
  formatTargetGradesSummary,
} from "../format";

describe("format helpers", () => {
  it("formatRelativeDue が残り時間を自然な日本語に変換する", () => {
    const now = 1_700_000_000_000;
    expect(formatRelativeDue(now - 1000, now)).toBe("復習可能");
    expect(formatRelativeDue(now + 10_000, now)).toBe("まもなく");
    expect(formatRelativeDue(now + 10 * 60_000, now)).toBe("10分後");
    expect(formatRelativeDue(now + 3 * 3_600_000, now)).toBe("3時間後");
    expect(formatRelativeDue(now + 4 * 86_400_000, now)).toBe("4日後");
  });

  it("状態と学年ラベルを正しく変換する", () => {
    expect(formatCardState(1)).toBe("学習中");
    expect(formatCardState(2)).toBe("復習");
    expect(formatGradeLabel(4)).toBe("小4");
    expect(formatGradeLabel(8)).toBe("中学・常用");
  });

  it("選択学年を簡潔な範囲表記にまとめる", () => {
    expect(formatTargetGradesSummary([1, 2, 3])).toBe("小1〜小3");
    expect(formatTargetGradesSummary([4, 5, 6, 8])).toBe("小4〜中学常用");
    expect(formatTargetGradesSummary([1, 2, 3, 4, 5, 6, 8])).toBe("全常用漢字");
    expect(formatTargetGradesSummary([1, 3, 8])).toBe("小1・小3・中学常用");
    expect(formatTargetGradesSummary([5])).toBe("小5");
  });
});
