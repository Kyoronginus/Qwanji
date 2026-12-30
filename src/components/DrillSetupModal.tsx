import { useEffect, useState } from "react";
import { formatLevelLabel, formatLevelsSummary } from "../core/scope";
import type { DrillLoad, GradeProgress } from "../core/types";
import { IconArrowRight, IconClose } from "./Icons";
import { SegmentedControl } from "./SegmentedControl";
import styles from "./DrillSetupModal.module.css";

export type DrillSetupMode = "weak" | "random" | "new";

interface DrillSetupModalProps {
  mode: DrillSetupMode;
  allGradeProgress: GradeProgress[];
  defaultGrades: number[];
  weakCount: number;
  onClose: () => void;
  onStart: (grades: number[], count: DrillLoad) => void;
}

const COUNT_OPTIONS: DrillLoad[] = [5, 10, 20];

function getRemaining(gp: GradeProgress): number {
  return Math.max(0, gp.total - gp.learned);
}

function resolveInitialGrades(
  mode: DrillSetupMode,
  allGradeProgress: GradeProgress[],
  defaultGrades: number[]
): number[] {
  if (mode === "weak") {
    return [];
  }
  if (mode === "random") {
    const valid = allGradeProgress
      .filter((gp) => defaultGrades.includes(gp.grade) && gp.total > 0)
      .map((gp) => gp.grade);
    if (valid.length > 0) return valid;
    return allGradeProgress.filter((gp) => gp.total > 0).map((gp) => gp.grade);
  }

  const available = allGradeProgress.filter((gp) => getRemaining(gp) > 0);
  const inDefault = available
    .filter((gp) => defaultGrades.includes(gp.grade))
    .map((gp) => gp.grade);
  if (inDefault.length > 0) return inDefault;
  return available.map((gp) => gp.grade);
}

export function DrillSetupModal({
  mode,
  allGradeProgress,
  defaultGrades,
  weakCount,
  onClose,
  onStart,
}: DrillSetupModalProps) {
  const [selectedGrades, setSelectedGrades] = useState<number[]>(() =>
    resolveInitialGrades(mode, allGradeProgress, defaultGrades)
  );
  const [count, setCount] = useState<DrillLoad>(mode === "new" ? 5 : 10);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const isWeak = mode === "weak";
  const isRandom = mode === "random";

  const toggleGrade = (grade: number) => {
    setSelectedGrades((prev) =>
      prev.includes(grade) ? prev.filter((g) => g !== grade) : [...prev, grade]
    );
  };

  const handleSelectDefault = () => {
    setSelectedGrades(resolveInitialGrades(mode, allGradeProgress, defaultGrades));
  };

  const handleSelectAll = () => {
    const grades = allGradeProgress
      .filter((gp) => (isRandom ? gp.total > 0 : getRemaining(gp) > 0))
      .map((gp) => gp.grade);
    setSelectedGrades(grades);
  };

  const selectedRows = allGradeProgress.filter((gp) =>
    selectedGrades.includes(gp.grade)
  );
  const selectedTotal = selectedRows.reduce((sum, gp) => sum + gp.total, 0);
  const selectedRemaining = selectedRows.reduce(
    (sum, gp) => sum + getRemaining(gp),
    0
  );
  const canStart = isWeak
    ? weakCount > 0
    : isRandom
      ? selectedGrades.length > 0 && selectedTotal > 0
      : selectedGrades.length > 0 && selectedRemaining > 0;

  const title = isWeak ? "よく間違える字" : isRandom ? "力だめし" : "新出漢字";
  const description = isWeak
    ? "一度学習したあと、復習で間違えた漢字を誤答の多い順に出題します。"
    : isRandom
      ? "復習スケジュールには影響せず、統計の「力だめし」に記録されます。"
      : "まだ学習していない漢字から出題します。範囲を選んで始めてください。";
  const startLabel = isWeak
    ? "よく間違える字をはじめる"
    : isRandom
      ? "力だめしをはじめる"
      : "新出漢字をはじめる";

  return (
    <div
      className={styles.backdrop}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="drill-setup-title"
      >
        <header className={styles.header}>
          <div className={styles.headingGroup}>
            <h2 id="drill-setup-title" className={styles.title}>
              {title}
            </h2>
            <p className={styles.description}>{description}</p>
          </div>
          <button
            type="button"
            className={styles.closeButton}
            aria-label="閉じる"
            onClick={onClose}
          >
            <IconClose size={18} />
          </button>
        </header>

        {isWeak ? (
          <section className={styles.section}>
            <div className={styles.sectionHeader}>
              <span className={styles.sectionLabel}>出題対象</span>
            </div>
            <div className={styles.summaryStrip}>
              <span>
                {weakCount > 0
                  ? "復習で間違えた漢字（誤答の多い順）"
                  : "対象の漢字はまだありません。復習中に間違えた字が自動で追加されます。"}
              </span>
              <span
                className={
                  weakCount > 0 ? styles.summaryCountDanger : styles.summaryCountMuted
                }
              >
                {weakCount > 0 ? `対象 ${weakCount}字` : "0字"}
              </span>
            </div>
          </section>
        ) : (
          <section className={styles.section}>
            <div className={styles.sectionHeader}>
              <span className={styles.sectionLabel}>出題する学年・段階</span>
              <div className={styles.shortcutRow}>
                <button
                  type="button"
                  className={styles.shortcutLink}
                  onClick={handleSelectDefault}
                >
                  設定範囲
                </button>
                <button
                  type="button"
                  className={styles.shortcutLink}
                  onClick={handleSelectAll}
                >
                  すべて選択
                </button>
              </div>
            </div>

            <div className={styles.gradeGrid}>
              {allGradeProgress.map((gp) => {
                const remaining = getRemaining(gp);
                const disabled = isRandom ? gp.total === 0 : remaining === 0;
                const selected = selectedGrades.includes(gp.grade) && !disabled;

                return (
                  <button
                    key={gp.grade}
                    type="button"
                    disabled={disabled}
                    aria-pressed={selected}
                    className={`${styles.gradeCard} ${
                      selected ? styles.gradeCardSelected : ""
                    }`}
                    onClick={() => toggleGrade(gp.grade)}
                  >
                    <span className={styles.gradeName}>
                      {formatLevelLabel(gp.grade)}
                    </span>
                    <span className={styles.gradeMeta}>
                      {isRandom
                        ? `${gp.total}字`
                        : remaining > 0
                          ? `残り ${remaining}字`
                          : "学習済み"}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className={styles.summaryStrip}>
              <span>
                出題範囲：<strong>{formatLevelsSummary(selectedGrades)}</strong>
              </span>
              <span className={styles.summaryCount}>
                {isRandom
                  ? `対象 ${selectedTotal}字`
                  : `未学習 残り ${selectedRemaining}字`}
              </span>
            </div>
          </section>
        )}

        <section className={styles.section}>
          <div className={styles.sectionHeader}>
            <span className={styles.sectionLabel}>問題数</span>
          </div>
          <SegmentedControl
            fullWidth
            ariaLabel="問題数"
            value={count}
            onChange={setCount}
            options={COUNT_OPTIONS.map((option) => ({
              value: option,
              label: `${option}問`,
            }))}
          />
        </section>

        <footer className={styles.footer}>
          <button
            type="button"
            className={styles.cancelButton}
            onClick={onClose}
          >
            キャンセル
          </button>
          <button
            type="button"
            className={styles.startButton}
            disabled={!canStart}
            onClick={() => onStart(selectedGrades, count)}
          >
            <span>{startLabel}</span>
            <IconArrowRight size={16} />
          </button>
        </footer>
      </div>
    </div>
  );
}
