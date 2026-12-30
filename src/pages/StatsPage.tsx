import { useState } from "react";
import { IconChevron } from "../components/Icons";
import { SegmentedControl } from "../components/SegmentedControl";
import { Sidebar } from "../components/Sidebar";
import type { NavTab } from "../components/Sidebar";
import {
  formatScopeLevelLabel,
  formatScopeSummary,
} from "../core/scope";
import { formatAccuracy } from "../core/retention";
import type { GradeStudyStats, ScopeMode, TestSessionRecord } from "../core/types";
import styles from "./StatsPage.module.css";

interface StatsPageProps {
  now: number;
  scopeMode: ScopeMode;
  dueCount: number;
  learnedCount: number;
  gradeStats: GradeStudyStats[];
  recentTestSessions: TestSessionRecord[];
  onSelectTab: (tab: NavTab) => void;
  onOpenGrade: (grade: number) => void;
}

type StatsMode = "study" | "test";

function formatShortDate(ms: number): string {
  const d = new Date(ms);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${m}/${day}`;
}

export function StatsPage({
  now,
  scopeMode,
  dueCount,
  learnedCount,
  gradeStats,
  recentTestSessions,
  onSelectTab,
  onOpenGrade,
}: StatsPageProps) {
  const [mode, setMode] = useState<StatsMode>("study");
  const unitLabel = scopeMode === "kanken" ? "級" : "学年";

  const totals = gradeStats.reduce(
    (acc, row) => ({
      totalKanji: acc.totalKanji + row.totalKanji,
      learnedCount: acc.learnedCount + row.learnedCount,
      masteredCount: acc.masteredCount + row.masteredCount,
      weakCount: acc.weakCount + row.weakCount,
      reviewAttempts: acc.reviewAttempts + row.reviewAttempts,
      reviewPassed: acc.reviewPassed + row.reviewPassed,
      testAttempts: acc.testAttempts + row.testAttempts,
      testPassed: acc.testPassed + row.testPassed,
      testedGrades: acc.testedGrades + (row.testAttempts > 0 ? 1 : 0),
    }),
    {
      totalKanji: 0,
      learnedCount: 0,
      masteredCount: 0,
      weakCount: 0,
      reviewAttempts: 0,
      reviewPassed: 0,
      testAttempts: 0,
      testPassed: 0,
      testedGrades: 0,
    }
  );

  const learnedPct =
    totals.totalKanji > 0
      ? Math.round((totals.learnedCount / totals.totalKanji) * 100)
      : 0;

  const latestSession = recentTestSessions[0] ?? null;
  const latestAccuracy = latestSession
    ? formatAccuracy(latestSession.passedChars, latestSession.totalChars)
    : "—";

  return (
    <div className={styles.shell}>
      <Sidebar
        activeTab="stats"
        dueCount={dueCount}
        learnedCount={learnedCount}
        now={now}
        onSelectTab={onSelectTab}
      />

      <main className={styles.stage}>
        <header className={styles.header}>
          <h1 className={styles.title}>統計</h1>

          <SegmentedControl
            role="tablist"
            ariaLabel="統計の切替"
            value={mode}
            onChange={setMode}
            options={[
              { value: "study", label: "通常学習" },
              { value: "test", label: "力だめし" },
            ]}
          />
        </header>

        {mode === "study" ? (
          <>
            <section className={styles.kpiGrid} aria-label="通常学習の集計">
              <div className={styles.kpiCard}>
                <span className={styles.kpiLabel}>総合正答率</span>
                <div className={styles.kpiValue}>
                  {formatAccuracy(totals.reviewPassed, totals.reviewAttempts)}
                </div>
                <span className={styles.kpiSub}>
                  累計 {totals.reviewPassed} / {totals.reviewAttempts}回
                </span>
              </div>

              <div className={styles.kpiCard}>
                <span className={styles.kpiLabel}>学習済み</span>
                <div className={styles.kpiValue}>
                  {totals.learnedCount}
                  <span className={styles.kpiUnit}> / {totals.totalKanji}字</span>
                </div>
                <span className={styles.kpiSub}>常用漢字の {learnedPct}%</span>
              </div>

              <div className={styles.kpiCard}>
                <span className={styles.kpiLabel}>定着済み</span>
                <div className={`${styles.kpiValue} ${styles.kpiAccent}`}>
                  {totals.masteredCount}
                  <span className={styles.kpiUnit}>字</span>
                </div>
                <span className={styles.kpiSub}>苦手 {totals.weakCount}字</span>
              </div>
            </section>

            <section
              className={styles.tableCard}
              aria-label={`${unitLabel}別の習得と正答率`}
            >
              <div className={styles.cardHeader}>
                <h2 className={styles.cardTitle}>
                  {unitLabel}別の習得・正答率
                </h2>
                <div className={styles.legend}>
                  <span className={styles.legendItem}>
                    <i className={`${styles.legendDot} ${styles.dotMastered}`} />
                    定着済み
                  </span>
                  <span className={styles.legendItem}>
                    <i className={`${styles.legendDot} ${styles.dotLearning}`} />
                    学習中
                  </span>
                  <span className={styles.legendItem}>
                    <i className={`${styles.legendDot} ${styles.dotNew}`} />
                    未学習
                  </span>
                </div>
              </div>

              <div className={styles.studyHead}>
                <span>{unitLabel}</span>
                <span>到達状況</span>
                <span className={styles.alignRight}>定着</span>
                <span className={styles.alignRight}>概算正答率</span>
                <span />
              </div>

              <div className={styles.tableBody}>
                {gradeStats.map((row) => {
                  const learningOnly = Math.max(0, row.learnedCount - row.masteredCount);
                  const masteredPct =
                    row.totalKanji > 0
                      ? (row.masteredCount / row.totalKanji) * 100
                      : 0;
                  const learningPct =
                    row.totalKanji > 0 ? (learningOnly / row.totalKanji) * 100 : 0;

                  return (
                    <button
                      key={row.grade}
                      type="button"
                      className={styles.studyRow}
                      onClick={() => onOpenGrade(row.grade)}
                    >
                      <span className={styles.gradeLabel}>
                        {formatScopeLevelLabel(row.grade, scopeMode)}
                      </span>

                      <div className={styles.progressCell}>
                        <div className={styles.progressTrack} aria-hidden="true">
                          <div
                            className={styles.segMastered}
                            style={{ width: `${masteredPct}%` }}
                          />
                          <div
                            className={styles.segLearning}
                            style={{ width: `${learningPct}%` }}
                          />
                        </div>
                        <span className={styles.progressMeta}>
                          {row.learnedCount} / {row.totalKanji}字
                        </span>
                      </div>

                      <span className={`${styles.monoCell} ${styles.alignRight}`}>
                        {row.masteredCount}字
                      </span>

                      <div className={`${styles.accCell} ${styles.alignRight}`}>
                        <span className={styles.accValue}>
                          {formatAccuracy(row.reviewPassed, row.reviewAttempts)}
                        </span>
                        {row.reviewAttempts > 0 && (
                          <span className={styles.accSub}>{row.reviewAttempts}回</span>
                        )}
                      </div>

                      <span className={styles.chevronCol}>
                        <IconChevron size={16} />
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </>
        ) : (
          <>
            <section className={styles.kpiGrid} aria-label="力だめしの集計">
              <div className={styles.kpiCard}>
                <span className={styles.kpiLabel}>力だめし正答率</span>
                <div className={styles.kpiValue}>
                  {formatAccuracy(totals.testPassed, totals.testAttempts)}
                </div>
                <span className={styles.kpiSub}>
                  累計 {totals.testPassed} / {totals.testAttempts}字
                </span>
              </div>

              <div className={styles.kpiCard}>
                <span className={styles.kpiLabel}>実施回数</span>
                <div className={styles.kpiValue}>
                  {recentTestSessions.length}
                  <span className={styles.kpiUnit}>回</span>
                </div>
                <span className={styles.kpiSub}>直近 {latestAccuracy}</span>
              </div>

              <div className={styles.kpiCard}>
                <span className={styles.kpiLabel}>受験済み{unitLabel}</span>
                <div className={`${styles.kpiValue} ${styles.kpiAccent}`}>
                  {totals.testedGrades}
                  <span className={styles.kpiUnit}>
                    {" "}
                    / {gradeStats.length}
                    {unitLabel}
                  </span>
                </div>
                <span className={styles.kpiSub}>1字以上解答</span>
              </div>
            </section>

            <div className={styles.testSplit}>
              <section
                className={styles.tableCard}
                aria-label={`${unitLabel}別の力だめし正答率`}
              >
                <div className={styles.cardHeader}>
                  <h2 className={styles.cardTitle}>
                    {unitLabel}別の力だめし正答率
                  </h2>
                </div>

                <div className={styles.tableBody}>
                  {gradeStats.map((row) => {
                    const pct =
                      row.testAttempts > 0
                        ? Math.round((row.testPassed / row.testAttempts) * 100)
                        : 0;
                    return (
                      <div key={row.grade} className={styles.testGradeRow}>
                        <span className={styles.gradeLabel}>
                          {formatScopeLevelLabel(row.grade, scopeMode)}
                        </span>
                        <div className={styles.progressTrack} aria-hidden="true">
                          <div
                            className={`${styles.segMastered} ${
                              row.testAttempts > 0 && pct < 50 ? styles.segLow : ""
                            }`}
                            style={{ width: `${row.testAttempts > 0 ? pct : 0}%` }}
                          />
                        </div>
                        <span className={`${styles.accValue} ${styles.alignRight}`}>
                          {formatAccuracy(row.testPassed, row.testAttempts)}
                        </span>
                        <span className={`${styles.monoMuted} ${styles.alignRight}`}>
                          {row.testPassed}/{row.testAttempts}字
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className={styles.tableCard} aria-label="最近の履歴">
                <div className={styles.cardHeader}>
                  <h2 className={styles.cardTitle}>最近の履歴</h2>
                </div>

                <div className={styles.tableBody}>
                  {recentTestSessions.length === 0 ? (
                    <div className={styles.emptyState}>
                      まだ力だめしの履歴がありません。
                      <br />
                      ホームの「力だめし」から受験できます。
                    </div>
                  ) : (
                    recentTestSessions.map((session) => {
                      const pct =
                        session.totalChars > 0
                          ? Math.round(
                              (session.passedChars / session.totalChars) * 100
                            )
                          : 0;
                      return (
                        <div key={session.sessionId} className={styles.historyRow}>
                          <span className={styles.historyDate}>
                            {formatShortDate(session.testedAt)}
                          </span>
                          <span className={styles.historyScope}>
                            {formatScopeSummary(session.grades, scopeMode)}
                          </span>
                          <span className={`${styles.monoMuted} ${styles.alignRight}`}>
                            {session.passedChars}/{session.totalChars}字
                          </span>
                          <span
                            className={`${styles.historyBadge} ${
                              pct >= 80
                                ? styles.badgeHigh
                                : pct < 50
                                  ? styles.badgeLow
                                  : styles.badgeMid
                            }`}
                          >
                            {pct}%
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>
              </section>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
