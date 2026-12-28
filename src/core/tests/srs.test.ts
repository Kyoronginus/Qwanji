import { describe, expect, it } from "vitest";
import {
  decideRating,
  previewReviewIntervals,
  scheduleKanjiReview,
} from "../srs";

describe("srs (FSRS-6)", () => {
  it("初回 Good で即日数ステップへ進み、再復習で間隔が伸び、Again は10分後に戻る", async () => {
    const t0 = new Date("2026-01-01T00:00:00Z").getTime();
    const opts = { enableFuzz: false } as const;

    const card1 = await scheduleKanjiReview("修", null, 3, t0, opts);
    expect(card1.reps).toBe(1);
    expect(card1.state).toBe(2);
    expect(card1.due - t0).toBeGreaterThanOrEqual(86_400_000);

    // 予定時刻に再び Good で正解
    const card2 = await scheduleKanjiReview("修", card1, 3, card1.due, opts);
    expect(card2.reps).toBe(2);
    expect(card2.due - card1.due).toBeGreaterThan(card1.due - t0);

    // 予定時刻に Again（不正解）→ 10分後に再学習
    const card3 = await scheduleKanjiReview("修", card2, 1, card2.due, opts);
    expect(card3.lapses).toBeGreaterThanOrEqual(1);
    expect(card3.due - card2.due).toBe(10 * 60_000);
  });

  it("decideRating が不正解・手動上書き・通常正解・初回既知優遇を正しく振り分ける", () => {
    expect(decideRating(false, 20, false)).toBe(1);
    expect(decideRating(true, 40, true)).toBe(2);
    expect(decideRating(true, 90, false)).toBe(3);
    expect(
      decideRating(true, 95, false, { isFirstTime: true, fastTrackKnown: true })
    ).toBe(4);
    expect(
      decideRating(true, 95, false, { isFirstTime: false, fastTrackKnown: true })
    ).toBe(3);
  });

  it("復習ペースと最長間隔・既知優遇の設定が次回間隔に反映される", async () => {
    const relaxed = await previewReviewIntervals({
      reviewPace: "relaxed",
      fastTrackKnown: false,
      maxReviewIntervalDays: 180,
    });
    const balanced = await previewReviewIntervals({
      reviewPace: "balanced",
      fastTrackKnown: false,
      maxReviewIntervalDays: 180,
    });
    const strict = await previewReviewIntervals({
      reviewPace: "strict",
      fastTrackKnown: false,
      maxReviewIntervalDays: 180,
    });
    const fastTracked = await previewReviewIntervals({
      reviewPace: "balanced",
      fastTrackKnown: true,
      maxReviewIntervalDays: 90,
    });

    expect(relaxed.firstDays).toBeGreaterThan(balanced.firstDays);
    expect(balanced.firstDays).toBeGreaterThan(strict.firstDays);
    expect(fastTracked.firstDays).toBeGreaterThan(balanced.firstDays);
    expect(fastTracked.thirdDays).toBeLessThanOrEqual(90);
  });
});
