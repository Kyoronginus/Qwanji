import type { CardState } from "./types";

export function formatRelativeDue(dueMs: number, nowMs: number): string {
  const diff = dueMs - nowMs;
  if (diff <= 0) return "復習可能";

  const minutes = Math.round(diff / 60_000);
  if (minutes < 1) return "まもなく";
  if (minutes < 60) return `${minutes}分後`;

  const hours = Math.round(diff / 3_600_000);
  if (hours < 24) return `${hours}時間後`;

  const days = Math.round(diff / 86_400_000);
  return `${days}日後`;
}

export function formatCardState(state: CardState): string {
  switch (state) {
    case 0:
      return "新規";
    case 1:
      return "学習中";
    case 2:
      return "復習";
    case 3:
      return "再学習";
  }
}

export function formatGradeLabel(grade: number): string {
  if (grade >= 1 && grade <= 6) return `小${grade}`;
  return "中学・常用";
}
