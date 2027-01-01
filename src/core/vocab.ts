import type { VocabTier } from "./types";

/**
 * 2周目以降（復習・力だめし等）の語彙ティア重み（Tier 1 : Tier 2 : Tier 3 = 6 : 3 : 1）。
 */
export const VOCAB_TIER_WEIGHTS: Record<VocabTier, number> = {
  1: 6,
  2: 3,
  3: 1,
};

export const VOCAB_TIER_LABELS: Record<VocabTier, string> = {
  1: "日常語",
  2: "一般語",
  3: "めずらしい語",
};

export interface VocabSelectionOptions {
  excludeRareVocab?: boolean;
  rng?: () => number;
}

export function normalizeVocabTier(raw: unknown): VocabTier {
  const num = Number(raw);
  if (num === 1 || num === 2 || num === 3) {
    return num;
  }
  return 1;
}

export function getVocabTierWeight(
  tier: VocabTier,
  excludeRareVocab: boolean
): number {
  if (excludeRareVocab && tier === 3) return 0;
  return VOCAB_TIER_WEIGHTS[tier];
}

function shuffleCopy<T>(items: readonly T[], rng: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

/**
 * ティア優先順（1 -> 2 -> 3、同ティア内はランダム）で並べる。
 * 初回（新出）・苦手復習向け。
 */
export function orderItemsByTierPriority<T>(
  items: readonly T[],
  getTier: (item: T) => VocabTier,
  rng: () => number = Math.random
): T[] {
  const buckets: Record<VocabTier, T[]> = { 1: [], 2: [], 3: [] };
  for (const item of items) {
    buckets[getTier(item)].push(item);
  }
  return [
    ...shuffleCopy(buckets[1], rng),
    ...shuffleCopy(buckets[2], rng),
    ...shuffleCopy(buckets[3], rng),
  ];
}

/**
 * ティア単位で 6:3:1（excludeRareVocab 時は 6:3:0）の重み付き抽出を行う。
 * まず「どのティアから引くか」を重みで選び、そのティア内から一様ランダムに取り出すため、
 * Tier 3 の熟語数が多い漢字でも 6:3:1 の比率が崩れない。
 * excludeRareVocab=true の場合、Tier 1/2 をすべて出し切った後ろに Tier 3 を置く（Tier 3 のみの漢字のフォールバックを保証）。
 */
export function orderItemsByTierWeight<T>(
  items: readonly T[],
  getTier: (item: T) => VocabTier,
  options: VocabSelectionOptions = {}
): T[] {
  if (items.length <= 1) return [...items];

  const excludeRareVocab = Boolean(options.excludeRareVocab);
  const rng = options.rng ?? Math.random;

  const queues: Record<VocabTier, T[]> = { 1: [], 2: [], 3: [] };
  for (const item of items) {
    queues[getTier(item)].push(item);
  }
  queues[1] = shuffleCopy(queues[1], rng);
  queues[2] = shuffleCopy(queues[2], rng);
  queues[3] = shuffleCopy(queues[3], rng);

  const cursors: Record<VocabTier, number> = { 1: 0, 2: 0, 3: 0 };
  const tiers: readonly VocabTier[] = [1, 2, 3];
  const result: T[] = [];

  while (result.length < items.length) {
    const activePositive: Array<{ tier: VocabTier; weight: number }> = [];
    let totalWeight = 0;

    for (const tier of tiers) {
      if (cursors[tier] >= queues[tier].length) continue;
      const w = getVocabTierWeight(tier, excludeRareVocab);
      if (w > 0) {
        activePositive.push({ tier, weight: w });
        totalWeight += w;
      }
    }

    if (totalWeight <= 0) {
      // 正の重みを持つティアが枯渇（excludeRareVocab=true で Tier 3 のみ残った場合）
      for (const tier of tiers) {
        while (cursors[tier] < queues[tier].length) {
          result.push(queues[tier][cursors[tier]++]);
        }
      }
      break;
    }

    let r = rng() * totalWeight;
    let chosen: VocabTier = activePositive[activePositive.length - 1].tier;
    for (const entry of activePositive) {
      r -= entry.weight;
      if (r < 0) {
        chosen = entry.tier;
        break;
      }
    }

    result.push(queues[chosen][cursors[chosen]++]);
  }

  return result;
}
