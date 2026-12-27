import { useMemo, useState } from "react";
import { IconArrowRight, IconChevron } from "../components/Icons";
import { Sidebar } from "../components/Sidebar";
import type { NavTab } from "../components/Sidebar";
import { formatRelativeDue } from "../core/format";
import {
  classifyRetentionStage,
  computeStrengthLevel,
  formatAccuracy,
  formatReadings,
} from "../core/retention";
import type { RetentionStage } from "../core/retention";
import type { GradeProgress, RetentionRow } from "../core/types";
import styles from "./RetentionPage.module.css";

interface RetentionPageProps {
  now: number;
  rows: RetentionRow[];
  dueCount: number;
  learnedCount: number;
  gradeProgress: GradeProgress[];
  onSelectTab: (tab: NavTab) => void;
  onStartDueReview: () => void;
  onInspectKanji: (char: string, grade: number) => void;
}

const STAGE_META: Array<{ key: RetentionStage; label: string }> = [
  { key: "due", label: "今すぐ復習" },
  { key: "learning", label: "学習中" },
  { key: "growing", label: "定着中" },
  { key: "mastered", label: "定着済み" },
];

export function RetentionPage({
  now,
  rows,
  dueCount,
  learnedCount,
  gradeProgress,
  onSelectTab,
  onStartDueReview,
  onInspectKanji,
}: RetentionPageProps) {
  const [activeStage, setActiveStage] = useState<RetentionStage>("due");

  const grouped = useMemo(() => {
    const map: Record<RetentionStage, RetentionRow[]> = {
      due: [],
      learning: [],
      growing: [],
      mastered: [],
    };
    for (const row of rows) {
      map[classifyRetentionStage(row.card, now)].push(row);
    }
    return map;
  }, [rows, now]);

  const visibleRows = grouped[activeStage];
  const dueInList = grouped.due.length;

  return (
    <div className={styles.shell}>
      <Sidebar
        activeTab="retention"
        dueCount={dueCount}
        learnedCount={learnedCount}
        gradeProgress={gradeProgress}
        now={now}
        onSelectTab={onSelectTab}
      />

      <main className={styles.stage}>
        <header className={styles.header}>
          <h1 className={styles.title}>復習・定着</h1>
          <button
            type="button"
            className={styles.primaryButton}
            disabled={dueInList === 0}
            onClick={onStartDueReview}
          >
            <span>
              {dueInList > 0 ? `今すぐ${dueInList}字を復習` : "復習待ちなし"}
            </span>
            {dueInList > 0 && <IconArrowRight size={15} />}
          </button>
        </header>

        {/* 4段階フィルタカード */}
        <section className={styles.stageGrid} aria-label="定着段階フィルタ">
          {STAGE_META.map((stage) => {
            const count = grouped[stage.key].length;
            const active = activeStage === stage.key;
            const valueClass =
              stage.key === "due" && count > 0
                ? styles.stageValueUrgent
                : stage.key === "mastered"
                  ? styles.stageValueAccent
                  : "";

            return (
              <button
                key={stage.key}
                type="button"
                className={`${styles.stageCard} ${active ? styles.stageCardActive : ""}`}
                onClick={() => setActiveStage(stage.key)}
              >
                <span className={styles.stageLabel}>{stage.label}</span>
                <span className={styles.stageCountRow}>
                  <span className={`${styles.stageValue} ${valueClass}`}>{count}</span>
                  <span className={styles.stageUnit}>字</span>
                </span>
              </button>
            );
          })}
        </section>

        {/* 定着一覧テーブル */}
        <section className={styles.tableCard} aria-label="漢字の定着一覧">
          <div className={styles.tableHead}>
            <div>漢字</div>
            <div>読み・主な熟語</div>
            <div>記憶の定着</div>
            <div className={styles.alignRight}>正答率</div>
            <div className={styles.alignRight}>次の復習</div>
            <div />
          </div>

          <div className={styles.tableBody}>
            {visibleRows.length === 0 ? (
              <div className={styles.emptyState}>
                {rows.length === 0
                  ? "まだ学習履歴がありません。ホームの「今日のドリル」から1問解くとここに記録されます。"
                  : "この段階に該当する漢字はありません。"}
              </div>
            ) : (
              visibleRows.map((row) => {
                const isDue = row.card.due <= now;
                const level = computeStrengthLevel(row.card, now);
                const wordsText =
                  row.sampleWords.length > 0 ? row.sampleWords.join("・") : "—";
                const dueLabel = isDue ? "今すぐ" : formatRelativeDue(row.card.due, now);

                return (
                  <button
                    key={row.card.char}
                    type="button"
                    className={styles.tableRow}
                    onClick={() => onInspectKanji(row.card.char, row.grade)}
                  >
                    <div className={styles.kanjiTile}>
                      <span>{row.card.char}</span>
                    </div>

                    <div className={styles.wordCol}>
                      <div className={styles.wordsText}>{wordsText}</div>
                      <div className={styles.yomiText}>
                        {formatReadings(row.onYomi, row.kunYomi)}
                      </div>
                    </div>

                    <div className={styles.strengthBars} aria-label={`定着度 ${level}/5`}>
                      {[1, 2, 3, 4, 5].map((lv) => (
                        <span
                          key={lv}
                          className={`${styles.strengthSeg} ${
                            lv <= level
                              ? isDue
                                ? styles.segUrgent
                                : styles.segFilled
                              : ""
                          }`}
                        />
                      ))}
                    </div>

                    <div className={`${styles.accCol} ${styles.alignRight}`}>
                      {formatAccuracy(row.passedCount, row.totalReviews)}
                    </div>

                    <div
                      className={`${styles.dueCol} ${styles.alignRight} ${
                        isDue ? styles.dueUrgent : ""
                      }`}
                    >
                      {dueLabel}
                    </div>

                    <div className={styles.chevronCol}>
                      <IconChevron size={15} />
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
