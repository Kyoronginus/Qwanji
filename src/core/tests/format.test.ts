import { describe, expect, it } from "vitest";
import {
  formatCardState,
  formatGradeLabel,
  formatRelativeDue,
  formatTargetGradesSummary,
} from "../format";
import {
  formatScopeLevelFullLabel,
  formatScopeLevelLabel,
  formatScopeSummary,
  sortScopeLevels,
} from "../scope";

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

  it("漢検モードのラベル・並び順・範囲表記を正しく扱う", () => {
    expect(formatScopeLevelLabel(100, "kanken")).toBe("10級");
    expect(formatScopeLevelLabel(25, "kanken")).toBe("準2級");
    expect(formatScopeLevelLabel(20, "kanken")).toBe("2級");
    expect(formatScopeLevelFullLabel(40, "kanken")).toBe("漢検 4級");
    expect(formatScopeLevelFullLabel(4, "grade")).toBe("小4");
    expect(sortScopeLevels([20, 40, 25, 30, 100], "kanken")).toEqual([
      100, 40, 30, 25, 20,
    ]);
    expect(formatScopeSummary([70, 60, 50, 40, 30, 25, 20], "kanken")).toBe(
      "7級〜2級"
    );
    expect(formatScopeSummary([40, 30, 20], "kanken")).toBe("4級〜3級・2級");
    expect(
      formatScopeSummary([100, 90, 80, 70, 60, 50, 40, 30, 25, 20], "kanken")
    ).toBe("全常用漢字");
    expect(formatScopeSummary([], "kanken")).toBe("未選択");
  });
});
