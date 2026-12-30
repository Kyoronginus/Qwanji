import { useMemo, useState } from "react";
import { IconArrowRight, IconChevron } from "../components/Icons";
import { Sidebar } from "../components/Sidebar";
import type { NavTab } from "../components/Sidebar";
import { formatRelativeDue } from "../core/format";
import { formatLevelLabel } from "../core/scope";
import {
  classifyRetentionStage,
  computeStrengthLevel,
  formatAccuracy,
  formatReadings,
} from "../core/retention";
import type { RetentionStage } from "../core/retention";
import type { RetentionRow } from "../core/types";
import styles from "./RetentionPage.module.css";

interface RetentionPageProps {
  now: number;
  rows: RetentionRow[];
  targetLevels: number[];
  dueCount: number;
  learnedCount: number;
  onSelectTab: (tab: NavTab) => void;
  onStartDueReview: () => void;
  onInspectKanji: (char: string, level: number) => void;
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
  targetLevels,
  dueCount,
  learnedCount,
  onSelectTab,
  onStartDueReview,
  onInspectKanji,
}: RetentionPageProps) {
  const [activeStage, setActiveStage] = useState<RetentionStage>("due");

  const grouped = useMemo(() => {
    const targetLevelSet = new Set(targetLevels);
    const map: Record<
      RetentionStage,
      { active: RetentionRow[]; excluded: RetentionRow[] }
    > = {
      due: { active: [], excluded: [] },
      learning: { active: [], excluded: [] },
      growing: { active: [], excluded: [] },
      mastered: { active: [], excluded: [] },
    };
    for (const row of rows) {
      const stage = classifyRetentionStage(row.card, now);
      if (targetLevelSet.has(row.kankenLevel)) {
        map[stage].active.push(row);
      } else {
        map[stage].excluded.push(row);
      }
    }
    return map;
  }, [rows, now, targetLevels]);

  const activeRows = grouped[activeStage].active;
  const excludedRows = grouped[activeStage].excluded;
  const dueInScope = grouped.due.active.length;

  return (
    <div className={styles.shell}>
      <Sidebar
        activeTab="retention"
        dueCount={dueCount}
        learnedCount={learnedCount}
        now={now}
        onSelectTab={onSelectTab}
      />

      <main className={styles.stage}>
        <header className={styles.header}>
          <h1 className={styles.title}>復習・定着</h1>
          <button
            type="button"
            className={styles.primaryButton}
            disabled={dueInScope === 0}
            onClick={onStartDueReview}
          >
            <span>
              {dueInScope > 0 ? `今すぐ${dueInScope}字を復習` : "復習待ちなし"}
            </span>
            {dueInScope > 0 && <IconArrowRight size={15} />}
          </button>
        </header>

        {/* 4段階フィルタカード */}
        <section className={styles.stageGrid} aria-label="定着段階フィルタ">
          {STAGE_META.map((stage) => {
            const count = grouped[stage.key].active.length;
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
            {activeRows.length === 0 && excludedRows.length === 0 ? (
              <div className={styles.emptyState}>
                {rows.length === 0
                  ? "まだ学習履歴がありません。ホームの「今日のドリル」から1問解くとここに記録されます。"
                  : "この段階に該当する漢字はありません。"}
              </div>
            ) : (
              <>
                {activeRows.map((row) => {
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
                      onClick={() =>
                        onInspectKanji(row.card.char, row.kankenLevel)
                      }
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
                })}

                {excludedRows.length > 0 && (
                  <>
                    <div className={styles.excludedDivider}>
                      <span>
                        出題範囲外（{excludedRows.length}字・ドリル対象外）
                      </span>
                      <span>タップで詳細確認</span>
                    </div>

                    {excludedRows.map((row) => {
                      const level = computeStrengthLevel(row.card, now);
                      const wordsText =
                        row.sampleWords.length > 0 ? row.sampleWords.join("・") : "—";

                      return (
                        <button
                          key={row.card.char}
                          type="button"
                          className={`${styles.tableRow} ${styles.tableRowExcluded}`}
                          onClick={() =>
                            onInspectKanji(row.card.char, row.kankenLevel)
                          }
                        >
                          <div className={styles.kanjiTile}>
                            <span>{row.card.char}</span>
                          </div>

                          <div className={styles.wordCol}>
                            <div className={styles.wordTitleRow}>
                              <span className={styles.wordsText}>{wordsText}</span>
                              <span className={styles.excludedTag}>
                                {formatLevelLabel(row.kankenLevel)} ・ 範囲外
                              </span>
                            </div>
                            <div className={styles.yomiText}>
                              {formatReadings(row.onYomi, row.kunYomi)}
                            </div>
                          </div>

                          <div className={styles.strengthBars} aria-label={`定着度 ${level}/5`}>
                            {[1, 2, 3, 4, 5].map((lv) => (
                              <span
                                key={lv}
                                className={`${styles.strengthSeg} ${
                                  lv <= level ? styles.segExcluded : ""
                                }`}
                              />
                            ))}
                          </div>

                          <div className={`${styles.accCol} ${styles.alignRight}`}>
                            {formatAccuracy(row.passedCount, row.totalReviews)}
                          </div>

                          <div
                            className={`${styles.dueCol} ${styles.alignRight} ${styles.dueExcluded}`}
                          >
                            対象外
                          </div>

                          <div className={styles.chevronCol}>
                            <IconChevron size={15} />
                          </div>
                        </button>
                      );
                    })}
                  </>
                )}
              </>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
