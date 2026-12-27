import { describe, expect, it } from "vitest";
import { buildSessionQueue, planDailyDrill } from "../session";
import type { Problem } from "../types";

function makeProblem(id: string): Problem {
  return {
    id,
    word: id,
    reading: "よみ",
    targetKanjis: ["修"],
    sentenceBefore: "",
    sentenceTarget: id,
    sentenceAfter: "",
    grade: 5,
    source: "custom",
  };
}

describe("buildSessionQueue", () => {
  it("期限切れ復習を先頭に並べ、重複を除いて新規を maxNew まで足す", () => {
    const queue = buildSessionQueue({
      dueProblems: [makeProblem("p1"), makeProblem("p2")],
      newProblems: [makeProblem("p2"), makeProblem("p3"), makeProblem("p4"), makeProblem("p5")],
      maxTotal: 10,
      maxNew: 2,
    });
    expect(queue.map((p) => p.id)).toEqual(["p1", "p2", "p3", "p4"]);
  });
});

describe("planDailyDrill", () => {
  it("復習優先で詰め、不足分を新出で自動補完して内訳を返す（復習0件でも枯渇しない）", () => {
    const mixed = planDailyDrill({
      dueProblems: [makeProblem("r1"), makeProblem("r2")],
      newProblems: [makeProblem("n1"), makeProblem("n2"), makeProblem("n3"), makeProblem("n4")],
      targetCount: 5,
    });
    expect(mixed.reviewCount).toBe(2);
    expect(mixed.newCount).toBe(3);
    expect(mixed.problems.map((p) => p.id)).toEqual(["r1", "r2", "n1", "n2", "n3"]);

    const newOnly = planDailyDrill({
      dueProblems: [],
      newProblems: [makeProblem("n1"), makeProblem("n2"), makeProblem("n3")],
      targetCount: 5,
    });
    expect(newOnly.reviewCount).toBe(0);
    expect(newOnly.newCount).toBe(3);
  });
});