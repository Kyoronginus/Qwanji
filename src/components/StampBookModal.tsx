import { useMemo, useState } from "react";
import {
  buildMonthCalendar,
  getMonthRangeMs,
  getMonthRefFromTimestamp,
  isSameMonth,
  shiftMonth,
} from "../core/stamps";
import type { ContinuitySummary, StampLogEntry } from "../core/stamps";
import { IconChevron, IconClose } from "./Icons";
import styles from "./StampBookModal.module.css";

interface StampBookModalProps {
  summary: ContinuitySummary;
  now: number;
  loadStampLogs?: (sinceMs: number) => StampLogEntry[];
  onClose: () => void;
}

const WEEKDAYS = ["月", "火", "水", "木", "金", "土", "日"];

export function StampBookModal({
  summary,
  now,
  loadStampLogs,
  onClose,
}: StampBookModalProps) {
  const currentMonth = useMemo(() => getMonthRefFromTimestamp(now), [now]);
  const [viewedMonth, setViewedMonth] = useState(() =>
    getMonthRefFromTimestamp(now)
  );
  const [loadedLogs, setLoadedLogs] = useState<{
    sinceMs: number;
    logs: StampLogEntry[];
  } | null>(null);

  const isCurrentMonth = isSameMonth(viewedMonth, currentMonth);

  const calendar = useMemo(() => {
    if (isCurrentMonth) {
      return {
        year: currentMonth.year,
        month: currentMonth.month,
        monthLabel: summary.monthLabel,
        monthStampCount: summary.monthStampCount,
        monthCharCount: summary.monthCharCount,
        monthGrid: summary.monthGrid,
      };
    }

    const { startMs } = getMonthRangeMs(viewedMonth);
    const logs = loadedLogs && loadedLogs.sinceMs <= startMs ? loadedLogs.logs : [];

    return buildMonthCalendar(
      logs,
      viewedMonth.year,
      viewedMonth.month,
      now,
      summary.dailyGoal
    );
  }, [isCurrentMonth, currentMonth, viewedMonth, now, summary, loadedLogs]);

  const handlePrevMonth = () => {
    const next = shiftMonth(viewedMonth, -1);
    if (loadStampLogs) {
      const { startMs } = getMonthRangeMs(next);
      if (!loadedLogs || loadedLogs.sinceMs > startMs) {
        setLoadedLogs({ sinceMs: startMs, logs: loadStampLogs(startMs) });
      }
    }
    setViewedMonth(next);
  };

  const handleNextMonth = () => {
    if (isSameMonth(viewedMonth, currentMonth)) return;
    setViewedMonth(shiftMonth(viewedMonth, 1));
  };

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
            <div className={styles.monthNav}>
              <button
                type="button"
                className={styles.navButton}
                onClick={handlePrevMonth}
                aria-label="前の月"
              >
                <IconChevron size={16} className={styles.chevronPrev} />
              </button>
              <h2 className={styles.title}>
                {calendar.year}年 {calendar.monthLabel}
              </h2>
              <button
                type="button"
                className={styles.navButton}
                onClick={handleNextMonth}
                disabled={isCurrentMonth}
                aria-label="次の月"
              >
                <IconChevron size={16} />
              </button>
            </div>
            <span className={styles.meta}>
              {calendar.monthStampCount}印 ・ {calendar.monthCharCount}字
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
          {calendar.monthGrid.map((cell, idx) => {
            if (cell.dayNumber === null) {
              return <div key={`blank-${idx}`} className={styles.emptySlot} />;
            }
            if (cell.isFuture || !cell.stamp) {
              return (
                <div
                  key={`${calendar.year}-${calendar.month}-${cell.dayNumber}`}
                  className={`${styles.cell} ${styles.cellFuture}`}
                >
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
