import type { ContinuitySummary } from "../core/stamps";
import { IconClose } from "./Icons";
import styles from "./StampBookModal.module.css";

interface StampBookModalProps {
  summary: ContinuitySummary;
  now: number;
  onClose: () => void;
}

const WEEKDAYS = ["月", "火", "水", "木", "金", "土", "日"];

export function StampBookModal({ summary, now, onClose }: StampBookModalProps) {
  const year = new Date(now).getFullYear();

  return (
    <div
      className={styles.backdrop}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="月間漢字スタンプ帳"
    >
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <header className={styles.header}>
          <div className={styles.titleRow}>
            <h2 className={styles.title}>
              {year}年 {summary.monthLabel}
            </h2>
            <span className={styles.meta}>
              {summary.monthStampCount}印 ・ {summary.monthCharCount}字
            </span>
          </div>
          <button
            type="button"
            className={styles.closeButton}
            onClick={onClose}
            aria-label="閉じる"
          >
            <IconClose size={18} />
          </button>
        </header>

        <div className={styles.weekdays}>
          {WEEKDAYS.map((day) => (
            <div key={day} className={styles.weekdayCell}>
              {day}
            </div>
          ))}
        </div>

        <div className={styles.grid}>
          {summary.monthGrid.map((cell, idx) => {
            if (cell.dayNumber === null) {
              return <div key={`blank-${idx}`} className={styles.emptySlot} />;
            }
            if (cell.isFuture || !cell.stamp) {
              return (
                <div key={cell.dayNumber} className={`${styles.cell} ${styles.cellFuture}`}>
                  <span className={styles.dayNum}>{cell.dayNumber}</span>
                </div>
              );
            }

            const { stamp } = cell;
            if (stamp.isToday && !stamp.stamped) {
              return (
                <div key={stamp.dateKey} className={`${styles.cell} ${styles.cellToday}`}>
                  <span className={styles.dayNumToday}>{stamp.dayNumber}</span>
                  <span className={styles.todayProgress}>
                    {stamp.count}/{summary.dailyGoal}
                  </span>
                </div>
              );
            }

            if (!stamp.stamped || !stamp.representativeChar) {
              return (
                <div key={stamp.dateKey} className={styles.cell}>
                  <span className={styles.dayNum}>{stamp.dayNumber}</span>
                  <span className={styles.restDot} />
                </div>
              );
            }

            return (
              <div key={stamp.dateKey} className={styles.cell}>
                <div className={styles.cellTop}>
                  <span className={styles.dayNum}>{stamp.dayNumber}</span>
                  <span className={styles.charCount}>{stamp.count}</span>
                </div>
                <div
                  className={`${styles.hanko} ${stamp.peak ? styles.hankoPeak : ""}`}
                  style={{ transform: `rotate(${stamp.rotationDeg}deg)` }}
                >
                  {stamp.representativeChar}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
