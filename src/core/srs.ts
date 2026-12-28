import { DefaultScheduler, Rating } from "ts-fsrs";
import type {
  CardState,
  KanjiCard,
  MaxReviewIntervalDays,
  ReviewPace,
  ReviewRating,
} from "./types";

export interface SrsScheduleOptions {
  reviewPace?: ReviewPace;
  maxReviewIntervalDays?: MaxReviewIntervalDays;
  enableFuzz?: boolean;
}

export interface ReviewIntervalPreview {
  firstDays: number;
  secondDays: number;
  thirdDays: number;
}

const DEFAULT_PACE: ReviewPace = "balanced";
const DEFAULT_MAX_INTERVAL: MaxReviewIntervalDays = 180;

export function paceToRetention(pace: ReviewPace): number {
  switch (pace) {
    case "relaxed":
      return 0.8;
    case "strict":
      return 0.9;
    case "balanced":
    default:
      return 0.85;
  }
}

function createScheduler(
  desiredRetention: number,
  maximumInterval: number,
  enableFuzz: boolean
) {
  return DefaultScheduler({
    version: "FSRS-6",
    desiredRetention,
    enableShortTerm: true,
    // 1ステップ構成にすることで、初回正解(Good/Easy)は即「数日後」へ進み、
    // 間違えた字(Again=10分)や不安定な字(Hard=15分)だけが当日再出題される。
    learningSteps: ["10m"],
    relearningSteps: ["10m"],
    enableFuzz,
    maximumInterval,
  });
}

const schedulerCache = new Map<string, ReturnType<typeof createScheduler>>();

function getScheduler(options?: SrsScheduleOptions) {
  const pace = options?.reviewPace ?? DEFAULT_PACE;
  const maxInterval = options?.maxReviewIntervalDays ?? DEFAULT_MAX_INTERVAL;
  const enableFuzz = options?.enableFuzz ?? true;
  const retention = paceToRetention(pace);
  const key = `${retention}:${maxInterval}:${enableFuzz ? 1 : 0}`;

  let cached = schedulerCache.get(key);
  if (!cached) {
    cached = createScheduler(retention, maxInterval, enableFuzz);
    schedulerCache.set(key, cached);
  }
  return cached;
}

export function decideRating(
  passed: boolean,
  score: number,
  overridden: boolean,
  options?: { isFirstTime?: boolean; fastTrackKnown?: boolean }
): ReviewRating {
  if (!passed) return Rating.Again;
  if (overridden || score < 70) return Rating.Hard;
  if (options?.isFirstTime && options?.fastTrackKnown && score >= 85) {
    return Rating.Easy;
  }
  return Rating.Good;
}

function stateToScheduleStatus(state: CardState): "new" | "learning" | "review" {
  if (state === 0) return "new";
  if (state === 2) return "review";
  return "learning";
}

export async function scheduleKanjiReview(
  char: string,
  prevCard: KanjiCard | null,
  rating: ReviewRating,
  nowMs: number,
  options?: SrsScheduleOptions
): Promise<KanjiCard> {
  const scheduler = await getScheduler(options);
  const now = new Date(nowMs);

  const fsrsCard = prevCard
    ? {
        cardId: prevCard.char,
        scheduleStatus: stateToScheduleStatus(prevCard.state),
        dueAt: new Date(prevCard.due),
        lastReviewAt:
          prevCard.lastReview === null ? null : new Date(prevCard.lastReview),
        state: prevCard.state,
        stability: prevCard.stability,
        difficulty: prevCard.difficulty,
        scheduledDays: prevCard.scheduledDays,
        learningStep: prevCard.learningStep,
        reps: prevCard.reps,
        lapses: prevCard.lapses,
      }
    : scheduler.newCard({ now, cardId: char });

  const { card } = scheduler.review({
    card: fsrsCard,
    grade: rating,
    now,
  });

  const elapsedDays =
    prevCard?.lastReview != null
      ? Math.max(0, Math.floor((nowMs - prevCard.lastReview) / 86_400_000))
      : 0;

  return {
    char,
    due: card.dueAt.getTime(),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsedDays,
    scheduledDays: card.scheduledDays,
    learningStep: card.learningStep,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state as CardState,
    lastReview: nowMs,
    updatedAt: nowMs,
  };
}

/**
 * 設定画面のライブプレビュー用：現在の設定で3回連続正解したときの間隔目安（日数）を実計算する。
 */
export async function previewReviewIntervals(params: {
  reviewPace: ReviewPace;
  fastTrackKnown: boolean;
  maxReviewIntervalDays: MaxReviewIntervalDays;
}): Promise<ReviewIntervalPreview> {
  const opts: SrsScheduleOptions = {
    reviewPace: params.reviewPace,
    maxReviewIntervalDays: params.maxReviewIntervalDays,
    enableFuzz: false,
  };
  const t0 = Date.UTC(2026, 0, 1);
  const firstGrade: ReviewRating = params.fastTrackKnown
    ? Rating.Easy
    : Rating.Good;

  const c1 = await scheduleKanjiReview("試", null, firstGrade, t0, opts);
  const c2 = await scheduleKanjiReview("試", c1, Rating.Good, c1.due, opts);
  const c3 = await scheduleKanjiReview("試", c2, Rating.Good, c2.due, opts);

  return {
    firstDays: Math.max(1, Math.round((c1.due - t0) / 86_400_000)),
    secondDays: Math.max(1, Math.round((c2.due - c1.due) / 86_400_000)),
    thirdDays: Math.max(1, Math.round((c3.due - c2.due) / 86_400_000)),
  };
}
