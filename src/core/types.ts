export type Point = [number, number];

export interface InkPoint {
  x: number;
  y: number;
  t: number; // ミリ秒タイムスタンプ（ML Kit 用）
}

export interface KanjiMeta {
  char: string;
  grade: number;
  kankenLevel?: number;
  strokeCount: number;
  freq?: number;
  onYomi: string[];
  kunYomi: string[];
}

export interface KanjiStrokes {
  char: string;
  strokes: Point[][];
}

export type VocabTier = 1 | 2 | 3;

export interface Problem {
  id: string;
  word: string;
  reading: string;
  targetKanjis: string[];
  sentenceBefore: string;
  sentenceTarget: string;
  sentenceAfter: string;
  definition?: string;
  grade: number;
  kankenLevel?: number;
  vocabTier?: VocabTier;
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

export interface TestLog {
  id: string;
  sessionId: string;
  char: string;
  problemId: string;
  testedAt: number;
  score: number;
  passed: boolean;
  overridden: boolean;
}

export interface GradeStudyStats {
  grade: number;
  totalKanji: number;
  learnedCount: number;
  masteredCount: number;
  weakCount: number;
  reviewAttempts: number;
  reviewPassed: number;
  testAttempts: number;
  testPassed: number;
}

export interface TestSessionRecord {
  sessionId: string;
  testedAt: number;
  totalChars: number;
  passedChars: number;
  grades: number[];
}

export type JudgeStrictness = "standard" | "lenient";
export type ReviewPace = "relaxed" | "balanced" | "strict";
export type BacklogOrder = "easiest_first" | "oldest_first";
export type NewKanjiOrder = "balanced" | "random" | "easiest_first";
export type MaxReviewIntervalDays = 90 | 180 | 365;

export interface AppSettings {
  targetGrades: number[];
  dailyNewLimit: number;
  dailyGoal: number;
  penOnlyMode: boolean;
  showGuide: boolean;
  judgeStrictness: JudgeStrictness;
  reviewPace: ReviewPace;
  fastTrackKnown: boolean;
  backlogOrder: BacklogOrder;
  newKanjiOrder: NewKanjiOrder;
  maxReviewIntervalDays: MaxReviewIntervalDays;
  excludeRareVocab: boolean;
}

export type DrillLoad = 5 | 10 | 20;

export interface SessionItemResult {
  char: string;
  word: string;
  passed: boolean;
  nextDueLabel: string;
}

export interface SessionProblemCharResult {
  char: string;
  passed: boolean;
  nextDueLabel?: string;
}

export interface SessionProblemResult {
  problemId: string;
  word: string;
  reading: string;
  definition?: string;
  vocabTier?: VocabTier;
  chars: SessionProblemCharResult[];
  allPassed: boolean;
}

export interface SessionSummary {
  modeLabel: string;
  requestedCount: number;
  problemCount: number;
  passedProblems: number;
  passedChars: number;
  totalChars: number;
  durationMs: number;
  isTestMode?: boolean;
  items: SessionItemResult[];
  problemResults: SessionProblemResult[];
}

export interface GradeProgress {
  grade: number;
  learned: number;
  total: number;
}

export interface RetentionRow {
  card: KanjiCard;
  grade: number;
  kankenLevel: number;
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
  kankenLevel: number;
  strokeCount: number;
  onYomi: string[];
  kunYomi: string[];
  sampleWords: string[];
  card: KanjiCard | null;
  totalReviews: number;
  passedCount: number;
  problemCount: number;
}