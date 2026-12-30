/**
 * 統一 10 段階コード（降順＝易しい→難しい。問題内の最大難易度は MIN で求められる）。
 * 100=小1, 90=小2, 80=小3, 70=小4, 60=小5, 50=小6,
 * 40=中学基礎, 30=中学発展, 25=高校基礎, 20=高校発展
 */
export const ALL_LEVELS: readonly number[] = [
  100, 90, 80, 70, 60, 50, 40, 30, 25, 20,
];

export const DEFAULT_TARGET_LEVELS: readonly number[] = [
  70, 60, 50, 40, 30, 25, 20,
];

const LEVEL_LABELS: Record<number, string> = {
  100: "小1",
  90: "小2",
  80: "小3",
  70: "小4",
  60: "小5",
  50: "小6",
  40: "中学基礎",
  30: "中学発展",
  25: "高校基礎",
  20: "高校発展",
};

const ALL_LEVEL_SET = new Set<number>(ALL_LEVELS);

export function gradeToDefaultKankenLevel(grade: number): number {
  switch (grade) {
    case 1:
      return 100;
    case 2:
      return 90;
    case 3:
      return 80;
    case 4:
      return 70;
    case 5:
      return 60;
    case 6:
      return 50;
    default:
      return 20;
  }
}

export function sortLevels(levels: number[]): number[] {
  const set = new Set(levels);
  return ALL_LEVELS.filter((lv) => set.has(lv));
}

/**
 * 旧学年コード（1〜6, 8）と新 10 段階コード（100〜20）を混在入力から正規化する。
 */
export function expandLegacyGradesToLevels(raw: number[]): number[] {
  const out = new Set<number>();
  for (const val of raw) {
    if (ALL_LEVEL_SET.has(val)) {
      out.add(val);
    } else if (val >= 1 && val <= 6) {
      out.add(gradeToDefaultKankenLevel(val));
    } else if (val === 8) {
      out.add(40);
      out.add(30);
      out.add(25);
      out.add(20);
    }
  }
  return sortLevels(Array.from(out));
}

export function formatLevelLabel(level: number): string {
  if (level in LEVEL_LABELS) {
    return LEVEL_LABELS[level];
  }
  if (level >= 1 && level <= 6) return `小${level}`;
  if (level === 8) return "中学・高校";
  return "高校発展";
}

/**
 * 選択中の 10 段階レベル配列を短い範囲表記へまとめる。
 * 例: [70,60,50,40,30,25,20] -> "小4〜高校発展", [40,30] -> "中学基礎〜中学発展"
 */
export function formatLevelsSummary(levels: number[]): string {
  const unique = sortLevels(levels);
  if (unique.length === 0) return "未選択";
  if (unique.length === ALL_LEVELS.length) return "全常用漢字";

  const ranges: string[] = [];
  let startIdx = ALL_LEVELS.indexOf(unique[0]);
  let prevIdx = startIdx;

  const pushRange = (from: number, to: number) => {
    if (from === to) {
      ranges.push(formatLevelLabel(ALL_LEVELS[from]));
    } else {
      ranges.push(
        `${formatLevelLabel(ALL_LEVELS[from])}〜${formatLevelLabel(ALL_LEVELS[to])}`
      );
    }
  };

  for (let i = 1; i < unique.length; i++) {
    const idx = ALL_LEVELS.indexOf(unique[i]);
    if (idx === prevIdx + 1) {
      prevIdx = idx;
    } else {
      pushRange(startIdx, prevIdx);
      startIdx = idx;
      prevIdx = idx;
    }
  }
  pushRange(startIdx, prevIdx);
  return ranges.join("・");
}

export function getLevelSectionGroup(
  level: number
): "elementary" | "secondary" {
  return level >= 50 ? "elementary" : "secondary";
}
