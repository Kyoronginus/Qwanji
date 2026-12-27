import { formatCardState, formatGradeLabel, formatRelativeDue } from "../core/format";
import type { AppSettings, KanjiCard } from "../core/types";
import type { DashboardSummary } from "../platform/repository";
import styles from "./HomePage.module.css";

interface HomePageProps {
  now: number;
  summary: DashboardSummary;
  cards: KanjiCard[];
  settings: AppSettings;
  queuedCount: number;
  mlKitReady: boolean;
  onStartSession: () => void;
  onStartFreePractice: () => void;
  onOpenSettings: () => void;
}

export function HomePage({
  now,
  summary,
  cards,
  settings,
  queuedCount,
  mlKitReady,
  onStartSession,
  onStartFreePractice,
  onOpenSettings,
}: HomePageProps) {
  const gradeText = settings.targetGrades.map(formatGradeLabel).join("・");

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div className={styles.titleGroup}>
          <h1 className={styles.title}>Qwanji</h1>
          <p className={styles.subtitle}>
            対象: {gradeText} / 問題数: {summary.totalProblems}問
            {mlKitReady ? " / ML Kit 有効" : ""}
          </p>
        </div>
        <button
          type="button"
          className={styles.settingsButton}
          onPointerDown={(e) => {
            e.preventDefault();
            onOpenSettings();
          }}
          onClick={(e) => {
            if (e.detail === 0) onOpenSettings();
          }}
        >
          設定
        </button>
      </header>

      <section className={styles.statsGrid}>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>復習待ち</span>
          <span
            className={`${styles.statValue} ${summary.dueCardsCount > 0 ? styles.statValueDue : ""}`}
          >
            {summary.dueCardsCount}
          </span>
          <span className={styles.statSub}>期限が来ている漢字</span>
        </div>

        <div className={styles.statCard}>
          <span className={styles.statLabel}>今日の学習</span>
          <span className={styles.statValue}>{summary.todayReviews}</span>
          <span className={styles.statSub}>累計 {summary.totalReviews} 回</span>
        </div>

        <div className={styles.statCard}>
          <span className={styles.statLabel}>学習済み漢字</span>
          <span className={styles.statValue}>{summary.learnedCardsCount}</span>
          <span className={styles.statSub}>対象 {summary.totalKanjiInTarget} 字中</span>
        </div>
      </section>

      <section className={styles.actions}>
        <button
          type="button"
          className={styles.primaryButton}
          disabled={queuedCount === 0}
          onPointerDown={(e) => {
            e.preventDefault();
            if (queuedCount > 0) onStartSession();
          }}
          onClick={(e) => {
            if (e.detail === 0 && queuedCount > 0) onStartSession();
          }}
        >
          {queuedCount > 0
            ? `今日の学習をはじめる（${queuedCount}問）`
            : "今日の復習・新規は完了"}
        </button>

        <button
          type="button"
          className={styles.secondaryButton}
          onPointerDown={(e) => {
            e.preventDefault();
            onStartFreePractice();
          }}
          onClick={(e) => {
            if (e.detail === 0) onStartFreePractice();
          }}
        >
          フリー練習（ランダム10問）
        </button>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle}>復習スケジュール（漢字ごと）</h2>
          <span className={styles.sectionMeta}>次回期限が近い順（最大100字）</span>
        </div>

        {cards.length === 0 ? (
          <div className={styles.emptyState}>
            まだ学習記録がありません。「今日の学習をはじめる」から1問解くと、ここに FSRS の次回復習予定が表示されます。
          </div>
        ) : (
          <div className={styles.cardGrid}>
            {cards.map((card) => {
              const isDue = card.due <= now;
              return (
                <div
                  key={card.char}
                  className={`${styles.kanjiCard} ${isDue ? styles.kanjiCardDue : ""}`}
                >
                  <div className={styles.kanjiRow}>
                    <span className={styles.kanjiChar}>{card.char}</span>
                    <span className={styles.stateTag}>{formatCardState(card.state)}</span>
                  </div>
                  <div className={`${styles.dueText} ${isDue ? styles.dueTextNow : ""}`}>
                    {formatRelativeDue(card.due, now)}
                  </div>
                  <div className={styles.cardMeta}>
                    回数 {card.reps} / ミス {card.lapses}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
