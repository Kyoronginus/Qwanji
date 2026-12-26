import { describe, expect, it } from "vitest";
import { matchKanji } from "../matcher";
import type { Point } from "../types";

// 簡易的な「十」の2画
const crossRef: Point[][] = [
  [[10, 50], [90, 50]], // 横画
  [[50, 10], [50, 90]], // 縦画
];

describe("matchKanji", () => {
  it("完全一致なら100点で合格する", () => {
    const res = matchKanji(crossRef, crossRef);
    expect(res.passed).toBe(true);
    expect(res.score).toBe(100);
  });

  it("書き順を逆にしても合格する（書き順不問）", () => {
    const reversedOrder = [crossRef[1], crossRef[0]];
    const res = matchKanji(reversedOrder, crossRef);
    expect(res.passed).toBe(true);
    expect(res.score).toBe(100);
  });

  it("小さく左上に寄せて書いても正規化で合格する", () => {
    const shiftedAndSmall: Point[][] = [
      [[5, 25], [45, 25]],
      [[25, 5], [25, 45]],
    ];
    const res = matchKanji(shiftedAndSmall, crossRef);
    expect(res.passed).toBe(true);
    expect(res.score).toBe(100);
  });

  it("画数が違う場合は不合格になる", () => {
    const res = matchKanji([crossRef[0]], crossRef);
    expect(res.passed).toBe(false);
    expect(res.reason).toBe("stroke_count_mismatch");
  });

  it("形が大きく違う場合は不合格になる", () => {
    const parallelLines: Point[][] = [
      [[10, 20], [90, 20]],
      [[10, 80], [90, 80]],
    ];
    const res = matchKanji(parallelLines, crossRef);
    expect(res.passed).toBe(false);
    expect(res.reason).toBe("shape_mismatch");
  });
});
