import { FUDEMARU } from "../assets/fudemaru";
import { IconArrowRight, IconCheck } from "../components/Icons";
import { formatDuration } from "../core/format";
import type { ContinuitySummary } from "../core/stamps";
import type { SessionSummary } from "../core/types";
import styles from "./ResultPage.module.css";

interface ResultPageProps {
  summary: SessionSummary;
  continuity: ContinuitySummary;
  onBackHome: () => void;
  onContinueDrill: () => void;
}

export function ResultPage({
  summary,
  continuity,
  onBackHome,
  onContinueDrill,
}: ResultPageProps) {
  const stampChar =
    continuity.todayChar ?? summary.items[summary.items.length - 1]?.char ?? "漢";

  return (
    <main className={styles.page}>
      <div className={styles.card}>
        {/* Top Celebratory Split: Fudemaru + Summary + Today's Stamp */}
        <div className={styles.headerRow}>
          <div className={styles.heroGroup}>
            <img
              src={FUDEMARU.cheering}
              alt="フデマル"
              className={styles.mascot}
            />
            <div className={styles.titleBlock}>
              <span className={styles.goalBadge}>
                {continuity.todayStamped && <IconCheck size={13} />}
                <span>
                  {continuity.todayStamped
                    ? `今日の目標 ${continuity.todayCount} / ${continuity.dailyGoal} 達成`
                    : `今日の書き取り ${continuity.todayCount} / ${continuity.dailyGoal}`}
                </span>
              </span>

              <h1 className={styles.title}>
                {summary.problemCount}問おつかれさまでした
              </h1>

              <div className={styles.statsRow}>
                <span>
                  正答{" "}
                  <strong>
                    {summary.passedChars} / {summary.totalChars}
                  </strong>
                </span>
                <span>
                  連続{" "}
                  <strong className={styles.statAccent}>
                    {continuity.streakDays}日
                  </strong>
                </span>
                <span>
                  所要 <strong>{formatDuration(summary.durationMs)}</strong>
                </span>
              </div>
            </div>
          </div>

          <div className={styles.stampBox}>
            {continuity.todayStamped ? (
              <>
                <div className={styles.hanko}>{stampChar}</div>
                <span className={styles.stampCaptionDone}>本日 押印済み</span>
              </>
            ) : (
              <>
                <div className={styles.stampPending}>
                  {continuity.todayCount}/{continuity.dailyGoal}
                </div>
                <span className={styles.stampCaptionPending}>
                  あと{Math.max(0, continuity.dailyGoal - continuity.todayCount)}字で押印
                </span>
              </>
            )}
          </div>
        </div>

        {/* Practiced Kanji Strip */}
        <section className={styles.practicedSection}>
          <div className={styles.sectionLabel}>今回書いた漢字</div>
          <div className={styles.itemsGrid}>
            {summary.items.map((item, idx) => (
              <div key={`${item.char}-${idx}`} className={styles.itemCard}>
                <div
                  className={`${styles.kanjiTile} ${item.passed ? styles.tilePass : styles.tileFail}`}
                >
                  <span>{item.char}</span>
                </div>
                <div className={styles.itemMeta}>
                  <div
                    className={
                      item.passed ? styles.itemStatusPass : styles.itemStatusFail
                    }
                  >
                    {item.passed ? "正解" : "要再確認"}
                  </div>
                  <div className={styles.itemNext}>{item.nextDueLabel}</div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Bottom Actions */}
        <footer className={styles.actions}>
          <button
            type="button"
            className={styles.secondaryButton}
            onPointerDown={(e) => {
              e.preventDefault();
              onBackHome();
            }}
            onClick={(e) => {
              if (e.detail === 0) onBackHome();
            }}
          >
            ホームへ戻る
          </button>

          <button
            type="button"
            className={styles.primaryButton}
            onPointerDown={(e) => {
              e.preventDefault();
              onContinueDrill();
            }}
            onClick={(e) => {
              if (e.detail === 0) onContinueDrill();
            }}
          >
            <span>もう{summary.requestedCount}問すすめる</span>
            <IconArrowRight size={16} />
          </button>
        </footer>
      </div>
    </main>
  );
}
