import type { Point } from "./types";

const RESAMPLE_COUNT = 16;

// チューニング用の判定閾値（0〜100 の正規化空間での距離）
const MAX_AVG_DISTANCE = 20;
const MAX_SINGLE_STROKE_DISTANCE = 35;

export interface MatchResult {
  passed: boolean;
  score: number; // 0〜100
  avgDistance: number;
  maxStrokeDistance: number;
  reason?: "empty" | "stroke_count_mismatch" | "shape_mismatch";
  expectedStrokes: number;
  actualStrokes: number;
}

function dist(a: Point, b: Point): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function resampleStroke(stroke: Point[], n: number): Point[] {
  if (stroke.length === 0) return [];
  if (stroke.length === 1) return Array.from({ length: n }, () => stroke[0]);

  const segLengths: number[] = [0];
  let totalLen = 0;
  for (let i = 1; i < stroke.length; i++) {
    totalLen += dist(stroke[i - 1], stroke[i]);
    segLengths.push(totalLen);
  }

  if (totalLen === 0) return Array.from({ length: n }, () => stroke[0]);

  const out: Point[] = [];
  let segIdx = 0;
  for (let i = 0; i < n; i++) {
    const target = (totalLen * i) / (n - 1);
    while (segIdx < segLengths.length - 2 && segLengths[segIdx + 1] < target) {
      segIdx++;
    }
    const segStart = segLengths[segIdx];
    const segEnd = segLengths[segIdx + 1];
    const t = segEnd === segStart ? 0 : (target - segStart) / (segEnd - segStart);
    const p0 = stroke[segIdx];
    const p1 = stroke[segIdx + 1];
    out.push([p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t]);
  }
  return out;
}

function normalizeStrokes(strokes: Point[][]): Point[][] {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const stroke of strokes) {
    for (const [x, y] of stroke) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }

  const width = maxX - minX;
  const height = maxY - minY;
  // 縦横比を崩さず、極小の点でもゼロ除算しないように下限を設ける
  const scale = Math.max(width, height, 10);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  return strokes.map((stroke) =>
    stroke.map(([x, y]) => [
      ((x - cx) / scale) * 100 + 50,
      ((y - cy) / scale) * 100 + 50,
    ])
  );
}

function strokeDistance(a: Point[], b: Point[]): number {
  const n = a.length;
  let forward = 0;
  let reverse = 0;
  for (let i = 0; i < n; i++) {
    forward += dist(a[i], b[i]);
    reverse += dist(a[i], b[n - 1 - i]);
  }
  // 逆向き描画は少しペナルティを乗せる（短い点などの揺れは許容しつつ逆筆を抑制）
  return Math.min(forward / n, (reverse / n) * 1.15);
}

// 1-indexed ハンガリー法（最小重み完全マッチング / O(K^3)）
function hungarian(costMatrix: number[][]): {
  totalCost: number;
  assignment: number[];
} {
  const n = costMatrix.length;
  const u = new Array<number>(n + 1).fill(0);
  const v = new Array<number>(n + 1).fill(0);
  const p = new Array<number>(n + 1).fill(0);
  const way = new Array<number>(n + 1).fill(0);

  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = new Array<number>(n + 1).fill(Infinity);
    const used = new Array<boolean>(n + 1).fill(false);

    do {
      used[j0] = true;
      const i0 = p[j0];
      let delta = Infinity;
      let j1 = 0;

      for (let j = 1; j <= n; j++) {
        if (!used[j]) {
          const cur = costMatrix[i0 - 1][j - 1] - u[i0] - v[j];
          if (cur < minv[j]) {
            minv[j] = cur;
            way[j] = j0;
          }
          if (minv[j] < delta) {
            delta = minv[j];
            j1 = j;
          }
        }
      }

      for (let j = 0; j <= n; j++) {
        if (used[j]) {
          u[p[j]] += delta;
          v[j] -= delta;
        } else {
          minv[j] -= delta;
        }
      }
      j0 = j1;
    } while (p[j0] !== 0);

    do {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0 !== 0);
  }

  const assignment = new Array<number>(n).fill(0);
  let totalCost = 0;
  for (let j = 1; j <= n; j++) {
    const row = p[j] - 1;
    const col = j - 1;
    assignment[row] = col;
    totalCost += costMatrix[row][col];
  }
  return { totalCost, assignment };
}

export function matchKanji(
  userStrokes: Point[][],
  refStrokes: Point[][]
): MatchResult {
  const actualStrokes = userStrokes.length;
  const expectedStrokes = refStrokes.length;

  if (actualStrokes === 0) {
    return {
      passed: false,
      score: 0,
      avgDistance: Infinity,
      maxStrokeDistance: Infinity,
      reason: "empty",
      expectedStrokes,
      actualStrokes,
    };
  }

  if (actualStrokes !== expectedStrokes) {
    return {
      passed: false,
      score: 0,
      avgDistance: Infinity,
      maxStrokeDistance: Infinity,
      reason: "stroke_count_mismatch",
      expectedStrokes,
      actualStrokes,
    };
  }

  const normUser = normalizeStrokes(
    userStrokes.map((s) => resampleStroke(s, RESAMPLE_COUNT))
  );
  const normRef = normalizeStrokes(
    refStrokes.map((s) => resampleStroke(s, RESAMPLE_COUNT))
  );

  const n = normUser.length;
  const costMatrix: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => strokeDistance(normUser[i], normRef[j]))
  );

  const { totalCost, assignment } = hungarian(costMatrix);
  const matchedDistances = assignment.map((col, row) => costMatrix[row][col]);
  const avgDistance = totalCost / n;
  const maxStrokeDistance = Math.max(...matchedDistances);

  const score = Math.round(Math.max(0, Math.min(100, 100 - avgDistance * 2.2)));
  const passed =
    avgDistance <= MAX_AVG_DISTANCE &&
    maxStrokeDistance <= MAX_SINGLE_STROKE_DISTANCE;

  return {
    passed,
    score,
    avgDistance: Math.round(avgDistance * 10) / 10,
    maxStrokeDistance: Math.round(maxStrokeDistance * 10) / 10,
    reason: passed ? undefined : "shape_mismatch",
    expectedStrokes,
    actualStrokes,
  };
}
