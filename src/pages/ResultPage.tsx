import { useState } from "react";
import { Fudemaru } from "../components/Fudemaru";
import type { FudemaruMood } from "../components/Fudemaru";
import { IconArrowRight, IconCheck } from "../components/Icons";
import { WordPopover } from "../components/WordPopover";
import { formatDuration } from "../core/format";
import type { ContinuitySummary } from "../core/stamps";
import type { SessionProblemResult, SessionSummary } from "../core/types";
import styles from "./ResultPage.module.css";

interface ResultPageProps {
  summary: SessionSummary;
  continuity: ContinuitySummary;
  onBackHome: () => void;
  onContinueDrill: () => void;
}

function renderWordChars(problem: SessionProblemResult) {
  let targetIdx = 0;
  return Array.from(problem.word).map((ch, idx) => {
    const target = problem.chars[targetIdx];
    if (target && target.char === ch) {
      targetIdx++;
      return (
        <span
          key={`${problem.problemId}-${idx}`}
          className={target.passed ? styles.wordCharPass : styles.wordCharFail}
        >
          {ch}
        </span>
      );
    }
    return (
      <span key={`${problem.problemId}-${idx}`} className={styles.wordCharPlain}>
        {ch}
      </span>
    );
  });
}

function formatDueSummary(problem: SessionProblemResult): string {
  const labels = problem.chars
    .map((ch) => ch.nextDueLabel ?? "")
    .filter((label) => label.length > 0);
  if (labels.length === 0) return "";
  if (labels.every((label) => label === labels[0])) {
    return `次回 ${labels[0]}`;
  }
  return problem.chars
    .filter((ch) => Boolean(ch.nextDueLabel))
    .map((ch) => `${ch.char} ${ch.nextDueLabel}`)
    .join("・");
}

export function ResultPage({
  summary,
  continuity,
  onBackHome,
  onContinueDrill,
}: ResultPageProps) {
  const [activePopover, setActivePopover] = useState<{
    index: number;
    anchorEl: HTMLElement;
  } | null>(null);
  const isTestMode = Boolean(summary.isTestMode);
  const hasAnyDefinition = summary.problemResults.some((p) =>
    Boolean(p.definition)
  );
  const accuracyPct =
    summary.totalChars > 0
      ? Math.round((summary.passedChars / summary.totalChars) * 100)
      : 0;
  const isAllPassed =
    summary.totalChars > 0 && summary.passedChars === summary.totalChars;

  const mascotMood: FudemaruMood = isAllPassed || (isTestMode && accuracyPct >= 80)
    ? "cheering"
    : accuracyPct >= 50
      ? "happy"
      : "sad";

  const title = isTestMode
    ? "力だめし 結果"
    : isAllPassed
      ? "全問正解"
      : `${summary.modeLabel} 完了`;

  const stampChar =
    continuity.todayChar ?? summary.items[summary.items.length - 1]?.char ?? "漢";

  return (
    <main className={styles.page}>
      <div className={styles.card}>
        {/* Top Summary Split: Fudemaru + Summary + Stamp or Score Rate */}
        <div className={styles.headerRow}>
          <div className={styles.heroGroup}>
            <Fudemaru mood={mascotMood} className={styles.mascot} interactive />
            <div className={styles.titleBlock}>
              <span
                className={`${styles.goalBadge} ${isTestMode ? styles.testBadge : ""}`}
              >
                {!isTestMode && continuity.todayStamped && <IconCheck size={13} />}
                <span>
                  {isTestMode
                    ? "力だめし ・ 復習スケジュールには影響しません"
                    : continuity.todayStamped
                      ? `今日の目標 ${continuity.todayCount} / ${continuity.dailyGoal} 達成`
                      : `今日の書き取り ${continuity.todayCount} / ${continuity.dailyGoal}`}
                </span>
              </span>

              <h1 className={styles.title}>{title}</h1>

              <div className={styles.statsRow}>
                <span>
                  熟語{" "}
                  <strong>
                    {summary.passedProblems} / {summary.problemCount}
                  </strong>
                </span>
                <span>
                  漢字{" "}
                  <strong>
                    {summary.passedChars} / {summary.totalChars}
                  </strong>
                </span>
                {!isTestMode && (
                  <span>
                    連続{" "}
                    <strong className={styles.statAccent}>
                      {continuity.streakDays}日
                    </strong>
                  </span>
                )}
                <span>
                  所要 <strong>{formatDuration(summary.durationMs)}</strong>
                </span>
              </div>
            </div>
          </div>

          <div className={styles.stampBox}>
            {isTestMode ? (
              <>
                <div
                  className={`${styles.scoreCircle} ${
                    accuracyPct >= 80
                      ? styles.scoreHigh
                      : accuracyPct >= 50
                        ? styles.scoreMid
                        : styles.scoreLow
                  }`}
                >
                  {accuracyPct}%
                </div>
                <span className={styles.stampCaptionPending}>正答率</span>
              </>
            ) : continuity.todayStamped ? (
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

        {/* Practiced Compound Words Grid */}
        <section className={styles.practicedSection}>
          <div className={styles.sectionHeader}>
            <span className={styles.sectionLabel}>今回出題された熟語</span>
            {hasAnyDefinition && (
              <span className={styles.sectionHint}>タップで意味を表示</span>
            )}
          </div>
          <div className={styles.wordsGrid}>
            {summary.problemResults.map((problem, idx) => {
              const dueText = !isTestMode ? formatDueSummary(problem) : "";
              const hasDef = Boolean(problem.definition);
              const isActive = activePopover?.index === idx;

              const content = (
                <>
                  <div className={styles.wordTopRow}>
                    <div className={styles.wordMain}>
                      <span className={styles.wordText}>
                        {renderWordChars(problem)}
                      </span>
                      <span className={styles.wordReading}>{problem.reading}</span>
                    </div>
                    <span
                      className={
                        problem.allPassed
                          ? styles.wordStatusPass
                          : styles.wordStatusFail
                      }
                    >
                      {problem.allPassed ? "正解" : "不正解"}
                    </span>
                  </div>

                  {dueText && <div className={styles.wordDue}>{dueText}</div>}
                </>
              );

              if (hasDef) {
                return (
                  <button
                    key={`${problem.problemId}-${idx}`}
                    type="button"
                    aria-expanded={isActive}
                    aria-controls={isActive ? "result-word-popover" : undefined}
                    className={`${styles.wordCard} ${styles.wordCardInteractive} ${
                      problem.allPassed ? styles.wordCardPass : styles.wordCardFail
                    } ${
                      isActive
                        ? problem.allPassed
                          ? styles.wordCardActivePass
                          : styles.wordCardActiveFail
                        : ""
                    }`}
                    onClick={(e) => {
                      const target = e.currentTarget;
                      setActivePopover((prev) =>
                        prev?.index === idx ? null : { index: idx, anchorEl: target }
                      );
                    }}
                  >
                    {content}
                  </button>
                );
              }

              return (
                <div
                  key={`${problem.problemId}-${idx}`}
                  className={`${styles.wordCard} ${
                    problem.allPassed ? styles.wordCardPass : styles.wordCardFail
                  }`}
                >
                  {content}
                </div>
              );
            })}
          </div>
        </section>

        {/* Bottom Actions */}
        <footer className={styles.actions}>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={onBackHome}
          >
            ホームへ戻る
          </button>

          <button
            type="button"
            className={styles.primaryButton}
            onClick={onContinueDrill}
          >
            <span>
              {isTestMode
                ? `もう${summary.requestedCount}問挑戦する`
                : `もう${summary.requestedCount}問すすめる`}
            </span>
            <IconArrowRight size={16} />
          </button>
        </footer>
      </div>

      {activePopover && summary.problemResults[activePopover.index]?.definition && (
        <WordPopover
          key={activePopover.index}
          id="result-word-popover"
          anchorEl={activePopover.anchorEl}
          word={summary.problemResults[activePopover.index].word}
          reading={summary.problemResults[activePopover.index].reading}
          definition={summary.problemResults[activePopover.index].definition!}
          tier={summary.problemResults[activePopover.index].vocabTier}
          onClose={() => setActivePopover(null)}
        />
      )}
    </main>
  );
}
