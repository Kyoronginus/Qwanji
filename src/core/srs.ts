import { DefaultScheduler, Rating } from "ts-fsrs";
import type { CardState, KanjiCard, ReviewRating } from "./types";

function createScheduler() {
    return DefaultScheduler({
        version: "FSRS-6",
        desiredRetention: 0.9,
        enableShortTerm: true,
        learningSteps: ["1m", "10m"],
        relearningSteps: ["10m"],
        enableFuzz: false,
    });
}

let schedulerPromise: ReturnType<typeof createScheduler> | null = null;

function getScheduler() {
    if (!schedulerPromise) {
        schedulerPromise = createScheduler();
    }
    return schedulerPromise;
}

// determine fsrs rating 
export function decideRating(
    passed: boolean,
    score: number,
    overridden: boolean
): ReviewRating {
    if (!passed) return Rating.Again;
    if (overridden || score < 70) return Rating.Hard;
    return Rating.Good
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
    nowMs: number
): Promise<KanjiCard> {
    const scheduler = await getScheduler();
    const now = new Date(nowMs);

    const fsrsCard = prevCard ? {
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
    } : scheduler.newCard({ now });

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