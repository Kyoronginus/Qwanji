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
}

export function buildSessionQueue({
  dueProblems,
  newProblems,
  maxTotal = 15,
  maxNew = 5,
}: SessionQueueOptions): Problem[] {
  const seen = new Set<string>();
  const queue: Problem[] = [];

  for (const p of dueProblems) {
    if (queue.length >= maxTotal) break;
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    queue.push(p);
  }

  let addedNew = 0;
  for (const p of newProblems) {
    if (queue.length >= maxTotal || addedNew >= maxNew) break;
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    queue.push(p);
    addedNew++;
  }

  return queue;
}

/**
 * パターンA（復習優先＋不足分は新出で自動補充）のセッション計画を作る。
 * 復習対象が0件でも枯渇せず、指定問題数ぶんの新出漢字を補完する。
 */
export function planDailyDrill(params: {
  dueProblems: Problem[];
  newProblems: Problem[];
  targetCount: number;
}): DailyDrillPlan {
  const { dueProblems, newProblems, targetCount } = params;
  const seen = new Set<string>();
  const problems: Problem[] = [];
  let reviewCount = 0;
  let newCount = 0;

  for (const p of dueProblems) {
    if (problems.length >= targetCount) break;
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    problems.push(p);
    reviewCount++;
  }

  for (const p of newProblems) {
    if (problems.length >= targetCount) break;
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    problems.push(p);
    newCount++;
  }

  const estimatedMinutes = Math.max(1, Math.round(problems.length * 0.45));
  return { problems, reviewCount, newCount, estimatedMinutes };
}