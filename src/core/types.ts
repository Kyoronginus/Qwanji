export type Point = [number, number];

export interface InkPoint {
  x: number;
  y: number;
  t: number; // ミリ秒タイムスタンプ（ML Kit 用）
}

export interface KanjiMeta {
  char: string;
  grade: number;
  strokeCount: number;
  freq?: number;
  onYomi: string[];
  kunYomi: string[];
}

export interface KanjiStrokes {
  char: string;
  strokes: Point[][];
}

export interface Problem {
  id: string;
  word: string;
  reading: string;
  targetKanjis: string[];
  sentenceBefore: string;
  sentenceTarget: string;
  sentenceAfter: string;
  grade: number;
  source: "tatoeba" | "custom" | "gemini";
}

export type CardState = 0 | 1 | 2 | 3;
export type ReviewRating = 1 | 2 | 3 | 4;

export interface KanjiCard {
  char: string;
  due: number;
  stability: number;
  difficulty: number;
  elapsedDays: number;
  scheduledDays: number;
  learningStep: number;
  reps: number;
  lapses: number;
  state: CardState;
  lastReview: number | null;
  updatedAt: number;
}

export interface ReviewLog {
  id: string;
  char: string;
  problemId: string;
  reviewedAt: number;
  score: number;
  passed: boolean;
  overridden: boolean;
  rating: ReviewRating;
}

export type JudgeStrictness = "standard" | "lenient";

export interface AppSettings {
  targetGrades: number[];
  dailyNewLimit: number;
  dailyGoal: number;
  penOnlyMode: boolean;
  showGuide: boolean;
  judgeStrictness: JudgeStrictness;
}

export type DrillLoad = 5 | 10 | 20;

export interface SessionItemResult {
  char: string;
  word: string;
  passed: boolean;
  nextDueLabel: string;
}

export interface SessionSummary {
  modeLabel: string;
  requestedCount: number;
  problemCount: number;
  passedChars: number;
  totalChars: number;
  durationMs: number;
  items: SessionItemResult[];
}

export interface GradeProgress {
  grade: number;
  learned: number;
  total: number;
}

export interface RetentionRow {
  card: KanjiCard;
  grade: number;
  strokeCount: number;
  onYomi: string[];
  kunYomi: string[];
  sampleWords: string[];
  totalReviews: number;
  passedCount: number;
}

export interface KanjiCatalogItem {
  char: string;
  grade: number;
  strokeCount: number;
  onYomi: string[];
  kunYomi: string[];
  sampleWords: string[];
  card: KanjiCard | null;
  totalReviews: number;
  passedCount: number;
  problemCount: number;
}