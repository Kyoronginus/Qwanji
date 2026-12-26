import { describe, expect, it } from "vitest";
import { buildSessionQueue } from "../session";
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