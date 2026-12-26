import { describe, expect, it } from "vitest";
import { decideRating, scheduleKanjiReview } from "../srs";

describe("srs (FSRS-6)", () => {
  it("初回 Good → 再復習 Good で次回間隔が伸び、Again で lapses が増える", async () => {
    const t0 = new Date("2026-01-01T00:00:00Z").getTime();

    const card1 = await scheduleKanjiReview("修", null, 3, t0);
    expect(card1.reps).toBe(1);
    expect(card1.due).toBeGreaterThan(t0);

    // 予定時刻に再び Good で正解
    const card2 = await scheduleKanjiReview("修", card1, 3, card1.due);
    expect(card2.reps).toBe(2);
    expect(card2.due - card1.due).toBeGreaterThan(card1.due - t0);

    // 予定時刻に Again（不正解）
    const card3 = await scheduleKanjiReview("修", card2, 1, card2.due);
    expect(card3.lapses).toBeGreaterThanOrEqual(1);
    expect(card3.due - card2.due).toBeLessThan(card2.due - card1.due);
  });

  it("decideRating が不正解・手動上書き・通常正解を正しく振り分ける", () => {
    expect(decideRating(false, 20, false)).toBe(1);
    expect(decideRating(true, 40, true)).toBe(2);
    expect(decideRating(true, 90, false)).toBe(3);
  });
});