import { describe, expect, it } from "vitest";
import type { VocabTier } from "../types";
import {
  normalizeVocabTier,
  orderItemsByTierPriority,
  orderItemsByTierWeight,
} from "../vocab";

function makeLcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

describe("vocab tier selection", () => {
  it("normalizeVocabTier は 1/2/3 以外を 1 に正規化する", () => {
    expect(normalizeVocabTier(1)).toBe(1);
    expect(normalizeVocabTier(2)).toBe(2);
    expect(normalizeVocabTier(3)).toBe(3);
    expect(normalizeVocabTier(undefined)).toBe(1);
    expect(normalizeVocabTier(99)).toBe(1);
  });

  it("orderItemsByTierPriority は常に Tier 1 -> 2 -> 3 の順に並べる", () => {
    const items: Array<{ word: string; tier: VocabTier }> = [
      { word: "t3a", tier: 3 },
      { word: "t2a", tier: 2 },
      { word: "t1a", tier: 1 },
      { word: "t3b", tier: 3 },
      { word: "t1b", tier: 1 },
    ];
    const ordered = orderItemsByTierPriority(items, (x) => x.tier, makeLcg(42));
    expect(ordered.map((x) => x.tier)).toEqual([1, 1, 2, 3, 3]);
  });

  it("orderItemsByTierWeight は Tier 3 の個数が多くても先頭要素をほぼ 6:3:1 のティア比率で選ぶ", () => {
    const items: Array<{ word: string; tier: VocabTier }> = [
      { word: "t1", tier: 1 },
      { word: "t2", tier: 2 },
      ...Array.from({ length: 10 }, (_, i) => ({
        word: `t3_${i}`,
        tier: 3 as VocabTier,
      })),
    ];

    const rng = makeLcg(12345);
    const counts: Record<VocabTier, number> = { 1: 0, 2: 0, 3: 0 };
    const trials = 3000;
    for (let i = 0; i < trials; i++) {
      const picked = orderItemsByTierWeight(items, (x) => x.tier, { rng })[0];
      counts[picked.tier]++;
    }

    const r1 = counts[1] / trials;
    const r2 = counts[2] / trials;
    const r3 = counts[3] / trials;

    expect(r1).toBeGreaterThan(0.56);
    expect(r1).toBeLessThan(0.64);
    expect(r2).toBeGreaterThan(0.26);
    expect(r2).toBeLessThan(0.34);
    expect(r3).toBeGreaterThan(0.07);
    expect(r3).toBeLessThan(0.13);
  });

  it("excludeRareVocab=true では Tier 1/2 があれば Tier 3 を先頭に出さず、Tier 3 のみならフォールバックする", () => {
    const mixed: Array<{ word: string; tier: VocabTier }> = [
      { word: "t1", tier: 1 },
      { word: "t2", tier: 2 },
      { word: "t3", tier: 3 },
    ];
    const rng = makeLcg(99);
    for (let i = 0; i < 100; i++) {
      const ordered = orderItemsByTierWeight(mixed, (x) => x.tier, {
        excludeRareVocab: true,
        rng,
      });
      expect(ordered[0].tier).not.toBe(3);
      expect(ordered[1].tier).not.toBe(3);
      expect(ordered[2].tier).toBe(3);
    }

    const onlyTier3: Array<{ word: string; tier: VocabTier }> = [
      { word: "t3a", tier: 3 },
      { word: "t3b", tier: 3 },
    ];
    const fallback = orderItemsByTierWeight(onlyTier3, (x) => x.tier, {
      excludeRareVocab: true,
      rng,
    });
    expect(fallback).toHaveLength(2);
    expect(fallback.every((x) => x.tier === 3)).toBe(true);
  });
});
