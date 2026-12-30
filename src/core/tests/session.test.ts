import { describe, expect, it } from "vitest";
import {
  buildSessionQueue,
  planDailyDrill,
  selectDistinctKanjiProblems,
  sliceDailyDrillPlan,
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

describe("sliceDailyDrillPlan", () => {
  it("20問計画から 5/10/20 を切り出すと常に先頭部分集合となり内訳も一致する", () => {
    const due = Array.from({ length: 12 }, (_, i) =>
      makeProblem(`r${i}`, [`R${i}`])
    );
    const fresh = Array.from({ length: 12 }, (_, i) =>
      makeProblem(`n${i}`, [`N${i}`])
    );
    const full = planDailyDrill({
      dueProblems: due,
      newProblems: fresh,
      targetCount: 20,
    });

    const p5 = sliceDailyDrillPlan(full, 5);
    const p10 = sliceDailyDrillPlan(full, 10);
    const p20 = sliceDailyDrillPlan(full, 20);

    expect(p5.problems).toEqual(full.problems.slice(0, 5));
    expect(p10.problems).toEqual(full.problems.slice(0, 10));
    expect(p20.problems).toEqual(full.problems.slice(0, 20));
    expect(p5.reviewCount).toBe(5);
    expect(p5.newCount).toBe(0);
    expect(p10.reviewCount).toBe(10);
    expect(p10.newCount).toBe(0);
    expect(p20.reviewCount).toBe(12);
    expect(p20.newCount).toBe(8);
  });

  it("Pass 2 フォールバックで新出の後ろに復習が追加されても reviewFlags に従って正確に数える", () => {
    const full = planDailyDrill({
      dueProblems: [
        makeProblem("修正", ["修", "正"]),
        makeProblem("修復", ["修", "復"]),
        makeProblem("修理", ["修", "理"]),
      ],
      newProblems: [makeProblem("確認", ["確", "認"])],
      targetCount: 4,
    });

    // Pass 1: 修正(復習), 確認(新出) -> Pass 2: 修復(復習), 修理(復習)
    expect(full.problems.map((p) => p.word)).toEqual([
      "修正",
      "確認",
      "修復",
      "修理",
    ]);
    expect(full.reviewFlags).toEqual([true, false, true, true]);

    const p2 = sliceDailyDrillPlan(full, 2);
    expect(p2.reviewCount).toBe(1);
    expect(p2.newCount).toBe(1);

    const p3 = sliceDailyDrillPlan(full, 3);
    expect(p3.reviewCount).toBe(2);
    expect(p3.newCount).toBe(1);
  });
});
