import type { Problem } from "./types";

export interface SessionQueueOptions {
  dueProblems: Problem[];
  newProblems: Problem[];
  maxTotal?: number;
  maxNew?: number;
}

export interface DailyDrillPlan {
  problems: Problem[];
  reviewCount: number;
  newCount: number;
  estimatedMinutes: number;
  reviewFlags?: boolean[];
}

function hasKanjiOverlap(problem: Problem, usedKanjis: Set<string>): boolean {
  return problem.targetKanjis.some((ch) => usedKanjis.has(ch));
}

function addUsedKanjis(problem: Problem, usedKanjis: Set<string>): void {
  for (const ch of problem.targetKanjis) {
    usedKanjis.add(ch);
  }
}

/**
 * 1セッション内で対象漢字が重複しない問題を優先的に選出する。
 * 重複なし候補だけで limit に満たない場合のみ、未採用の残余問題から補完する。
 */
export function selectDistinctKanjiProblems(
  candidates: Problem[],
  limit: number,
  initialUsedKanjis?: Iterable<string>
): Problem[] {
  if (limit <= 0 || candidates.length === 0) return [];

  const seenIds = new Set<string>();
  const seenWords = new Set<string>();
  const usedKanjis = new Set<string>(initialUsedKanjis ?? []);
  const picked: Problem[] = [];

  // Pass 1: 対象漢字が一切かぶらない問題を優先採用
  for (const p of candidates) {
    if (picked.length >= limit) break;
    if (seenIds.has(p.id) || seenWords.has(p.word)) continue;
    if (hasKanjiOverlap(p, usedKanjis)) continue;
    seenIds.add(p.id);
    seenWords.add(p.word);
    addUsedKanjis(p, usedKanjis);
    picked.push(p);
  }

  // Pass 2: 候補プールが小さくて足りない場合のみ、熟語重複を避けつつ補完
  if (picked.length < limit) {
    for (const p of candidates) {
      if (picked.length >= limit) break;
      if (seenIds.has(p.id) || seenWords.has(p.word)) continue;
      seenIds.add(p.id);
      seenWords.add(p.word);
      picked.push(p);
    }
  }

  return picked;
}

export function buildSessionQueue({
  dueProblems,
  newProblems,
  maxTotal = 15,
  maxNew = 5,
}: SessionQueueOptions): Problem[] {
  const seenIds = new Set<string>();
  const seenWords = new Set<string>();
  const usedKanjis = new Set<string>();
  const queue: Problem[] = [];
  let addedNew = 0;

  const tryTake = (p: Problem, isNew: boolean, allowOverlap: boolean): boolean => {
    if (queue.length >= maxTotal) return false;
    if (isNew && addedNew >= maxNew) return false;
    if (seenIds.has(p.id) || seenWords.has(p.word)) return false;
    if (!allowOverlap && hasKanjiOverlap(p, usedKanjis)) return false;

    seenIds.add(p.id);
    seenWords.add(p.word);
    addUsedKanjis(p, usedKanjis);
    queue.push(p);
    if (isNew) addedNew++;
    return true;
  };

  for (const p of dueProblems) tryTake(p, false, false);
  for (const p of newProblems) tryTake(p, true, false);

  if (queue.length < maxTotal) {
    for (const p of dueProblems) tryTake(p, false, true);
    for (const p of newProblems) tryTake(p, true, true);
  }

  return queue;
}

/**
 * パターンA（復習優先＋不足分は新出で自動補充）のセッション計画を作る。
 * 1セッション内で同じ漢字を含む別熟語が連続しないよう、対象漢字の重複を避けて選出する。
 */
export function planDailyDrill(params: {
  dueProblems: Problem[];
  newProblems: Problem[];
  targetCount: number;
}): DailyDrillPlan {
  const { dueProblems, newProblems, targetCount } = params;
  const seenIds = new Set<string>();
  const seenWords = new Set<string>();
  const usedKanjis = new Set<string>();
  const problems: Problem[] = [];
  const reviewFlags: boolean[] = [];
  let reviewCount = 0;
  let newCount = 0;

  const tryTake = (p: Problem, isReview: boolean, allowOverlap: boolean): void => {
    if (problems.length >= targetCount) return;
    if (seenIds.has(p.id) || seenWords.has(p.word)) return;
    if (!allowOverlap && hasKanjiOverlap(p, usedKanjis)) return;

    seenIds.add(p.id);
    seenWords.add(p.word);
    addUsedKanjis(p, usedKanjis);
    problems.push(p);
    reviewFlags.push(isReview);
    if (isReview) {
      reviewCount++;
    } else {
      newCount++;
    }
  };

  // Pass 1: 対象漢字が重複しない問題だけで復習→新出の順に詰める
  for (const p of dueProblems) tryTake(p, true, false);
  for (const p of newProblems) tryTake(p, false, false);

  // Pass 2: 対象学年・復習候補が少なくて不足した場合のみフォールバック
  if (problems.length < targetCount) {
    for (const p of dueProblems) tryTake(p, true, true);
    for (const p of newProblems) tryTake(p, false, true);
  }

  const estimatedMinutes = Math.max(1, Math.round(problems.length * 0.45));
  return { problems, reviewCount, newCount, estimatedMinutes, reviewFlags };
}

/**
 * あらかじめ作成した毎日のドリル計画（最大20問）の先頭 targetCount 問を切り出す。
 * 問題数切替時の再抽選を防ぎ、表示と実際の出題内容を一致させる。
 */
export function sliceDailyDrillPlan(
  plan: DailyDrillPlan,
  targetCount: number
): DailyDrillPlan {
  const limit = Math.max(0, targetCount);
  const problems = plan.problems.slice(0, limit);
  const reviewFlags = plan.reviewFlags
    ? plan.reviewFlags.slice(0, limit)
    : problems.map((_, i) => i < plan.reviewCount);

  let reviewCount = 0;
  let newCount = 0;
  for (const isReview of reviewFlags) {
    if (isReview) {
      reviewCount++;
    } else {
      newCount++;
    }
  }

  const estimatedMinutes = Math.max(1, Math.round(problems.length * 0.45));
  return { problems, reviewCount, newCount, estimatedMinutes, reviewFlags };
}
