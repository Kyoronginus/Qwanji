import { useEffect, useState } from "react";
import {
  formatScopeLevelLabel,
  formatScopeSummary,
} from "../core/scope";
import type { DrillLoad, GradeProgress, ScopeMode } from "../core/types";
import { IconArrowRight, IconClose } from "./Icons";
import { SegmentedControl } from "./SegmentedControl";
import styles from "./DrillSetupModal.module.css";

export type DrillSetupMode = "random" | "new";

interface DrillSetupModalProps {
  mode: DrillSetupMode;
  scopeMode: ScopeMode;
  allGradeProgress: GradeProgress[];
  defaultGrades: number[];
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
  scopeMode,
  allGradeProgress,
  defaultGrades,
  onClose,
  onStart,
}: DrillSetupModalProps) {
  const [selectedGrades, setSelectedGrades] = useState<number[]>(() =>
    resolveInitialGrades(mode, allGradeProgress, defaultGrades)
  );
  const [count, setCount] = useState<DrillLoad>(mode === "random" ? 10 : 5);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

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
  const canStart = isRandom
    ? selectedGrades.length > 0 && selectedTotal > 0
    : selectedGrades.length > 0 && selectedRemaining > 0;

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
              {isRandom ? "力だめし" : "新出漢字"}
            </h2>
            <p className={styles.description}>
              {isRandom
                ? "復習スケジュールには影響せず、統計の「力だめし」に記録されます。"
                : "まだ学習していない漢字から出題します。範囲を選んで始めてください。"}
            </p>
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

        <section className={styles.section}>
          <div className={styles.sectionHeader}>
            <span className={styles.sectionLabel}>
              {scopeMode === "kanken" ? "出題する級" : "出題する学年"}
            </span>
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

          <div
            className={`${styles.gradeGrid} ${
              scopeMode === "kanken" ? styles.gradeGridKanken : ""
            }`}
          >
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
                    {formatScopeLevelLabel(gp.grade, scopeMode)}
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
              出題範囲：
              <strong>{formatScopeSummary(selectedGrades, scopeMode)}</strong>
            </span>
            <span className={styles.summaryCount}>
              {isRandom
                ? `対象 ${selectedTotal}字`
                : `未学習 残り ${selectedRemaining}字`}
            </span>
          </div>
        </section>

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
            <span>{isRandom ? "力だめしをはじめる" : "新出漢字をはじめる"}</span>
            <IconArrowRight size={16} />
          </button>
        </footer>
      </div>
    </div>
  );
}
