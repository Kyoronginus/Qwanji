import { describe, expect, it } from "vitest";
import {
  buildSessionQueue,
  planDailyDrill,
  selectDistinctKanjiProblems,
} from "../session";
import type { Problem } from "../types";

function makeProblem(id: string, targetKanjis: string[] = [id]): Problem {
  return {
    id,
    word: id,
    reading: "よみ",
    targetKanjis,
    sentenceBefore: "",
    sentenceTarget: id,
    sentenceAfter: "",
    grade: 5,
    source: "custom",
  };
}

describe("selectDistinctKanjiProblems", () => {
  it("別熟語でも対象漢字がかぶる問題を後回しにし、重複しない問題を優先する", () => {
    const candidates = [
      makeProblem("修正", ["修", "正"]),
      makeProblem("修復", ["修", "復"]),
      makeProblem("確認", ["確", "認"]),
      makeProblem("計画", ["計", "画"]),
    ];

    const selected = selectDistinctKanjiProblems(candidates, 3);
    expect(selected.map((p) => p.word)).toEqual(["修正", "確認", "計画"]);
  });

  it("重複なし候補だけでは上限に満たない場合、未採用問題からフォールバック補完する", () => {
    const candidates = [
      makeProblem("修正", ["修", "正"]),
      makeProblem("修復", ["修", "復"]),
      makeProblem("修理", ["修", "理"]),
    ];

    const selected = selectDistinctKanjiProblems(candidates, 3);
    expect(selected.map((p) => p.word)).toEqual(["修正", "修復", "修理"]);
  });
});

describe("buildSessionQueue", () => {
  it("期限切れ復習を先頭に並べ、重複を除いて新規を maxNew まで足す", () => {
    const queue = buildSessionQueue({
      dueProblems: [makeProblem("p1", ["一"]), makeProblem("p2", ["二"])],
      newProblems: [
        makeProblem("p2", ["二"]),
        makeProblem("p3", ["三"]),
        makeProblem("p4", ["四"]),
        makeProblem("p5", ["五"]),
      ],
      maxTotal: 10,
      maxNew: 2,
    });
    expect(queue.map((p) => p.id)).toEqual(["p1", "p2", "p3", "p4"]);
  });
});

describe("planDailyDrill", () => {
  it("復習優先で詰め、不足分を新出で自動補完して内訳を返す（復習0件でも枯渇しない）", () => {
    const mixed = planDailyDrill({
      dueProblems: [makeProblem("r1", ["修"]), makeProblem("r2", ["確"])],
      newProblems: [
        makeProblem("n1", ["経"]),
        makeProblem("n2", ["済"]),
        makeProblem("n3", ["検"]),
        makeProblem("n4", ["討"]),
      ],
      targetCount: 5,
    });
    expect(mixed.reviewCount).toBe(2);
    expect(mixed.newCount).toBe(3);
    expect(mixed.problems.map((p) => p.id)).toEqual(["r1", "r2", "n1", "n2", "n3"]);

    const newOnly = planDailyDrill({
      dueProblems: [],
      newProblems: [
        makeProblem("n1", ["経"]),
        makeProblem("n2", ["済"]),
        makeProblem("n3", ["検"]),
      ],
      targetCount: 5,
    });
    expect(newOnly.reviewCount).toBe(0);
    expect(newOnly.newCount).toBe(3);
  });

  it("復習と新出をまたいでも同じ漢字が重複しない問題を優先する", () => {
    const plan = planDailyDrill({
      dueProblems: [
        makeProblem("修正", ["修", "正"]),
        makeProblem("修復", ["修", "復"]),
      ],
      newProblems: [
        makeProblem("正義", ["正", "義"]),
        makeProblem("確認", ["確", "認"]),
        makeProblem("計画", ["計", "画"]),
      ],
      targetCount: 3,
    });
    expect(plan.problems.map((p) => p.word)).toEqual(["修正", "確認", "計画"]);
    expect(plan.reviewCount).toBe(1);
    expect(plan.newCount).toBe(2);
  });
});
