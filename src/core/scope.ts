import type { AppSettings, ScopeMode } from "./types";

export const ALL_GRADE_LEVELS: readonly number[] = [1, 2, 3, 4, 5, 6, 8];

/**
 * 漢検級コード（降順＝易しい→難しい。問題内の最大難易度は MIN で求められる）。
 * 10級=100, 9級=90, 8級=80, 7級=70, 6級=60, 5級=50, 4級=40, 3級=30, 準2級=25, 2級=20
 */
export const ALL_KANKEN_LEVELS: readonly number[] = [
  100, 90, 80, 70, 60, 50, 40, 30, 25, 20,
];

export const DEFAULT_TARGET_GRADES: readonly number[] = [4, 5, 6, 8];
export const DEFAULT_TARGET_KANKEN_LEVELS: readonly number[] = [
  70, 60, 50, 40, 30, 25, 20,
];

const KANKEN_LABELS: Record<number, string> = {
  100: "10級",
  90: "9級",
  80: "8級",
  70: "7級",
  60: "6級",
  50: "5級",
  40: "4級",
  30: "3級",
  25: "準2級",
  20: "2級",
};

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

export function getAllScopeLevels(mode: ScopeMode): number[] {
  return mode === "kanken" ? [...ALL_KANKEN_LEVELS] : [...ALL_GRADE_LEVELS];
}

export function getActiveTargetLevels(settings: AppSettings): number[] {
  return settings.scopeMode === "kanken"
    ? settings.targetKankenLevels
    : settings.targetGrades;
}

export function sortScopeLevels(levels: number[], mode: ScopeMode): number[] {
  const order = mode === "kanken" ? ALL_KANKEN_LEVELS : ALL_GRADE_LEVELS;
  const set = new Set(levels);
  return order.filter((lv) => set.has(lv));
}

export function formatScopeLevelLabel(level: number, mode: ScopeMode): string {
  if (mode === "kanken") {
    return KANKEN_LABELS[level] ?? "2級";
  }
  if (level >= 1 && level <= 6) return `小${level}`;
  return "中学・常用";
}

export function formatScopeLevelFullLabel(level: number, mode: ScopeMode): string {
  if (mode === "kanken") {
    return `漢検 ${KANKEN_LABELS[level] ?? "2級"}`;
  }
  if (level >= 1 && level <= 6) return `小${level}`;
  return "中学・常用";
}

function formatCompactScopeLevel(level: number, mode: ScopeMode): string {
  if (mode === "kanken") {
    return KANKEN_LABELS[level] ?? "2級";
  }
  return level >= 1 && level <= 6 ? `小${level}` : "中学常用";
}

/**
 * 選択中の学年／漢検級配列を短い範囲表記へまとめる。
 * 例: grade [4,5,6,8] -> "小4〜中学常用" / kanken [70,60,50,40,30,25,20] -> "7級〜2級"
 */
export function formatScopeSummary(levels: number[], mode: ScopeMode): string {
  const order = mode === "kanken" ? ALL_KANKEN_LEVELS : ALL_GRADE_LEVELS;
  const unique = order.filter((lv) => levels.includes(lv));
  if (unique.length === 0) return "未選択";
  if (unique.length === order.length) return "全常用漢字";

  const ranges: string[] = [];
  let startIdx = order.indexOf(unique[0]);
  let prevIdx = startIdx;

  const pushRange = (from: number, to: number) => {
    if (from === to) {
      ranges.push(formatCompactScopeLevel(order[from], mode));
    } else {
      ranges.push(
        `${formatCompactScopeLevel(order[from], mode)}〜${formatCompactScopeLevel(order[to], mode)}`
      );
    }
  };

  for (let i = 1; i < unique.length; i++) {
    const idx = order.indexOf(unique[i]);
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

export function getScopeSectionGroup(
  level: number,
  mode: ScopeMode
): "elementary" | "secondary" {
  if (mode === "kanken") {
    return level >= 50 ? "elementary" : "secondary";
  }
  return level <= 6 ? "elementary" : "secondary";
}
