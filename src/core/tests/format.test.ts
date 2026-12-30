import { describe, expect, it } from "vitest";
import {
  formatCardState,
  formatGradeLabel,
  formatRelativeDue,
  formatTargetGradesSummary,
} from "../format";
import {
  ALL_LEVELS,
  expandLegacyGradesToLevels,
  formatLevelLabel,
  formatLevelsSummary,
  sortLevels,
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

  it("状態と統一10段階ラベルを正しく変換する", () => {
    expect(formatCardState(1)).toBe("学習中");
    expect(formatCardState(2)).toBe("復習");
    expect(formatLevelLabel(100)).toBe("小1");
    expect(formatLevelLabel(70)).toBe("小4");
    expect(formatLevelLabel(50)).toBe("小6");
    expect(formatLevelLabel(40)).toBe("中学基礎");
    expect(formatLevelLabel(30)).toBe("中学発展");
    expect(formatLevelLabel(25)).toBe("高校基礎");
    expect(formatLevelLabel(20)).toBe("高校発展");
    expect(formatGradeLabel(4)).toBe("小4");
    expect(formatGradeLabel(8)).toBe("中学・高校");
  });

  it("選択範囲を簡潔な表記にまとめ、旧学年コードを10段階へ展開する", () => {
    expect(sortLevels([20, 40, 25, 30, 100])).toEqual([100, 40, 30, 25, 20]);
    expect(formatLevelsSummary([100, 90, 80])).toBe("小1〜小3");
    expect(formatLevelsSummary([70, 60, 50, 40, 30, 25, 20])).toBe(
      "小4〜高校発展"
    );
    expect(formatLevelsSummary([40, 30, 20])).toBe(
      "中学基礎〜中学発展・高校発展"
    );
    expect(formatLevelsSummary([...ALL_LEVELS])).toBe("全常用漢字");
    expect(formatLevelsSummary([])).toBe("未選択");
    expect(formatTargetGradesSummary([40])).toBe("中学基礎");

    expect(expandLegacyGradesToLevels([4, 5, 6, 8])).toEqual([
      70, 60, 50, 40, 30, 25, 20,
    ]);
    expect(expandLegacyGradesToLevels([1, 3, 25])).toEqual([100, 80, 25]);
  });
});
