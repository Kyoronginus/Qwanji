import { describe, expect, it } from "vitest";
import { filterKanjiCandidates, normalizeKanjiCandidate } from "../ocr";

describe("normalizeKanjiCandidate", () => {
  it("同形カタカナ・記号・康熙部首を対応する漢字へ正規化する", () => {
    expect(normalizeKanjiCandidate("ニ")).toBe("二");
    expect(normalizeKanjiCandidate("ﾆ")).toBe("二");
    expect(normalizeKanjiCandidate("=")).toBe("二");
    expect(normalizeKanjiCandidate("カ")).toBe("力");
    expect(normalizeKanjiCandidate("ロ")).toBe("口");
    expect(normalizeKanjiCandidate("エ")).toBe("工");
    expect(normalizeKanjiCandidate("タ")).toBe("夕");
    expect(normalizeKanjiCandidate("ハ")).toBe("八");
    expect(normalizeKanjiCandidate("ー")).toBe("一");
    expect(normalizeKanjiCandidate("+")).toBe("十");
    expect(normalizeKanjiCandidate("\u2F06")).toBe("二"); // Kangxi radical ⼆
  });

  it("ひらがな・非同形カタカナ・英数字・複数文字は除外する", () => {
    expect(normalizeKanjiCandidate("あ")).toBeNull();
    expect(normalizeKanjiCandidate("ア")).toBeNull();
    expect(normalizeKanjiCandidate("ミ")).toBeNull();
    expect(normalizeKanjiCandidate("2")).toBeNull();
    expect(normalizeKanjiCandidate("２")).toBeNull();
    expect(normalizeKanjiCandidate("O")).toBeNull();
    expect(normalizeKanjiCandidate("二人")).toBeNull();
    expect(normalizeKanjiCandidate("")).toBeNull();
  });
});

describe("filterKanjiCandidates", () => {
  it("カタカナ「ニ」が1位・漢字「二」が2位のとき、「二」を1位に昇格し重複を除く", () => {
    const result = filterKanjiCandidates([
      { text: "ニ", score: 0.1 },
      { text: "二", score: 0.2 },
      { text: "こ", score: 0.3 },
      { text: "2", score: 0.4 },
      { text: "三", score: 0.5 },
    ]);
    expect(result.map((c) => c.text)).toEqual(["二", "三"]);
    expect(result[0].score).toBe(0.1);
  });

  it("非同形カタカナ「ミ」が1位でも除外され、漢字「三」が1位になる", () => {
    const result = filterKanjiCandidates([
      { text: "ミ" },
      { text: "三" },
      { text: "川" },
    ]);
    expect(result.map((c) => c.text)).toEqual(["三", "川"]);
  });

  it("漢字候補が1件もない場合は空配列を返す", () => {
    const result = filterKanjiCandidates([
      { text: "あ" },
      { text: "ア" },
      { text: "12" },
    ]);
    expect(result).toEqual([]);
  });
});
