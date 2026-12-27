import type { KanjiCard } from "./types";

export type RetentionStage = "due" | "learning" | "growing" | "mastered";
export type CatalogStatus = "new" | "weak" | "learning" | "mastered";

/**
 * カードをUI用の4段階（専門用語なし）に分類する。
 */
export function classifyRetentionStage(
  card: KanjiCard,
  nowMs: number
): RetentionStage {
  if (card.due <= nowMs) return "due";
  if (card.state === 2 && card.scheduledDays >= 21) return "mastered";
  if (card.state === 2 && card.scheduledDays >= 3) return "growing";
  return "learning";
}

/**
 * 記憶の定着バー用の 1〜5 段階を算出する。
 */
export function computeStrengthLevel(card: KanjiCard, nowMs: number): 1 | 2 | 3 | 4 | 5 {
  const stage = classifyRetentionStage(card, nowMs);
  if (stage === "mastered") return 5;
  if (stage === "growing") return 4;
  if (stage === "due") {
    if (card.lapses >= 2 || card.reps <= 1) return 1;
    if (card.state === 2) return 3;
    return 2;
  }
  // learning
  if (card.scheduledDays >= 1 || card.reps >= 2) return 3;
  return 2;
}

/**
 * 漢字一覧のステータスバッジ・フィルタ用分類。
 */
export function classifyCatalogStatus(
  card: KanjiCard | null,
  totalReviews: number,
  passedCount: number
): CatalogStatus {
  if (!card) return "new";
  const accuracy = totalReviews > 0 ? passedCount / totalReviews : 1;
  if (card.lapses > 0 && (card.state === 3 || accuracy < 0.7)) {
    return "weak";
  }
  if (card.state === 2 && card.scheduledDays >= 21) {
    return "mastered";
  }
  return "learning";
}

export function formatAccuracy(passedCount: number, totalReviews: number): string {
  if (totalReviews <= 0) return "—";
  return `${Math.round((passedCount / totalReviews) * 100)}%`;
}

export function formatReadings(onYomi: string[], kunYomi: string[]): string {
  const parts = [...onYomi.slice(0, 2), ...kunYomi.slice(0, 2)].filter(Boolean);
  return parts.length > 0 ? parts.join("・") : "—";
}
