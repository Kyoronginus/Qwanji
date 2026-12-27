import { describe, expect, it } from "vitest";
import {
  classifyCatalogStatus,
  classifyRetentionStage,
  computeStrengthLevel,
  formatAccuracy,
} from "../retention";
import type { KanjiCard } from "../types";

const NOW = 1_700_000_000_000;

function makeCard(overrides: Partial<KanjiCard>): KanjiCard {
  return {
    char: "修",
    due: NOW + 86_400_000,
    stability: 1,
    difficulty: 5,
    elapsedDays: 0,
    scheduledDays: 1,
    learningStep: 0,
    reps: 1,
    lapses: 0,
    state: 1,
    lastReview: NOW - 1000,
    updatedAt: NOW - 1000,
    ...overrides,
  };
}

describe("retention classification", () => {
  it("4段階（今すぐ復習 / 学習中 / 定着中 / 定着済み）へ正しく分類する", () => {
    expect(classifyRetentionStage(makeCard({ due: NOW - 1 }), NOW)).toBe("due");
    expect(
      classifyRetentionStage(makeCard({ due: NOW + 60_000, state: 1, scheduledDays: 0 }), NOW)
    ).toBe("learning");
    expect(
      classifyRetentionStage(makeCard({ due: NOW + 5 * 86_400_000, state: 2, scheduledDays: 5 }), NOW)
    ).toBe("growing");
    expect(
      classifyRetentionStage(
        makeCard({ due: NOW + 30 * 86_400_000, state: 2, scheduledDays: 30 }),
        NOW
      )
    ).toBe("mastered");
  });

  it("定着度バー(1-5)と一覧ステータス(new/weak/learning/mastered)を判定する", () => {
    const mastered = makeCard({ state: 2, scheduledDays: 30 });
    expect(computeStrengthLevel(mastered, NOW)).toBe(5);
    expect(classifyCatalogStatus(mastered, 5, 5)).toBe("mastered");

    const weak = makeCard({ state: 3, lapses: 2, due: NOW - 10 });
    expect(computeStrengthLevel(weak, NOW)).toBe(1);
    expect(classifyCatalogStatus(weak, 4, 2)).toBe("weak");

    expect(classifyCatalogStatus(null, 0, 0)).toBe("new");
    expect(formatAccuracy(3, 4)).toBe("75%");
    expect(formatAccuracy(0, 0)).toBe("—");
  });
});
