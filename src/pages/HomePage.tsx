import { useState } from "react";
import { FUDEMARU } from "../assets/fudemaru";
import {
  IconArrowRight,
  IconBook,
  IconCheck,
  IconChevron,
  IconShuffle,
  IconSliders,
  IconTarget,
} from "../components/Icons";
import { Sidebar } from "../components/Sidebar";
import type { NavTab } from "../components/Sidebar";
import { StampBookModal } from "../components/StampBookModal";
import { formatTargetGradesSummary } from "../core/format";
import type { DailyDrillPlan } from "../core/session";
import type { ContinuitySummary } from "../core/stamps";
import type { DrillLoad } from "../core/types";
import type { DashboardSummary } from "../platform/repository";
import styles from "./HomePage.module.css";

interface HomePageProps {
  now: number;
  summary: DashboardSummary;
  continuity: ContinuitySummary;
  targetGrades: number[];
  targetLearnedCount: number;
  targetTotalCount: number;
  weakCount: number;
  drillLoad: DrillLoad;
  drillPlan: DailyDrillPlan;
  onChangeLoad: (load: DrillLoad) => void;
  onSelectTab: (tab: NavTab) => void;
  onStartDailyDrill: () => void;
  onStartWeakDrill: () => void;
  onStartNewDrill: () => void;
  onStartRandomDrill: () => void;
  onOpenFilterSettings: () => void;
}

const LOAD_OPTIONS: DrillLoad[] = [5, 10, 20];

export function HomePage({
  now,
  summary,
  continuity,
  targetGrades,
  targetLearnedCount,
  targetTotalCount,
  weakCount,
  drillLoad,
  drillPlan,
  onChangeLoad,
  onSelectTab,
  onStartDailyDrill,
  onStartWeakDrill,
  onStartNewDrill,
  onStartRandomDrill,
  onOpenFilterSettings,
}: HomePageProps) {
  const [stampModalOpen, setStampModalOpen] = useState(false);

  const isFresh = summary.learnedCardsCount === 0 && continuity.todayCount === 0;
  const isReviewCleared = !isFresh && summary.dueCardsCount === 0;

  const mascotSrc = isFresh
    ? FUDEMARU.waving
    : isReviewCleared
      ? FUDEMARU.cheering
      : drillLoad === 20
        ? FUDEMARU.glasses
        : FUDEMARU.book;

  const heroTitle = isFresh ? "最初のドリル" : "今日のドリル";
  const totalInPlan = drillPlan.problems.length;
  const reviewPct =
    totalInPlan > 0 ? Math.round((drillPlan.reviewCount / totalInPlan) * 100) : 0;
  const newPct =
    totalInPlan > 0 ? Math.round((drillPlan.newCount / totalInPlan) * 100) : 0;
  const goalPct = Math.min(
    100,
    Math.round((continuity.todayCount / continuity.dailyGoal) * 100)
  );

  const targetGradesLabel = formatTargetGradesSummary(targetGrades);
  const targetProgressPct =
    targetTotalCount > 0
      ? Math.round((targetLearnedCount / targetTotalCount) * 100)
      : 0;

  return (
    <div className={styles.shell}>
      <Sidebar
        activeTab="home"
        dueCount={summary.dueCardsCount}
        learnedCount={summary.learnedCardsCount}
        now={now}
        onSelectTab={onSelectTab}
      />

      <main className={styles.stage}>
        {/* 1. 継続の証：10日間の丸印漢字スタンプ帯 */}
        <section className={styles.stampBand} aria-label="継続スタンプ">
          <div className={styles.streakBlock}>
            <div className={styles.streakNumbers}>
              <span className={styles.streakValue}>{continuity.streakDays}</span>
              <span
                className={`${styles.streakUnit} ${continuity.streakDays === 0 ? styles.streakUnitMuted : ""}`}
              >
                日連続
              </span>
            </div>
            <div className={styles.dividerV} />
          </div>

          <div className={styles.stampRow}>
            {continuity.recent10Days.map((day) => {
              if (day.isToday && !day.stamped) {
                return (
                  <div key={day.dateKey} className={styles.stampCell}>
                    <div className={styles.todayCircle}>
                      {day.count}/{continuity.dailyGoal}
                    </div>
                    <span className={styles.dayLabelToday}>{day.label}</span>
                  </div>
                );
              }

              if (!day.stamped || !day.representativeChar) {
                return (
                  <div key={day.dateKey} className={styles.stampCell}>
                    <div className={styles.emptyCircle}>·</div>
                    <span className={styles.dayLabel}>{day.label}</span>
                  </div>
                );
              }

              return (
                <div key={day.dateKey} className={styles.stampCell}>
                  <div
                    className={`${styles.hanko} ${day.peak ? styles.hankoPeak : ""}`}
                    style={{ transform: `rotate(${day.rotationDeg}deg)` }}
                  >
                    {day.representativeChar}
                  </div>
                  <span
                    className={day.isToday ? styles.dayLabelToday : styles.dayLabel}
                  >
                    {day.label}
                  </span>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            className={styles.monthButton}
            onClick={() => setStampModalOpen(true)}
          >
            <span className={styles.monthName}>{continuity.monthLabel}</span>
            <span className={styles.monthCount}>{continuity.monthStampCount}印</span>
            <IconChevron size={14} />
          </button>
        </section>

        {/* 2. 主役カード：今日のドリル（パターンA・ネタバレなし・フデマル付き） */}
        <section className={styles.heroCard} aria-label="今日のドリル">
          <div className={styles.heroLeft}>
            <div className={styles.heroHead}>
              <div className={styles.heroTitleRow}>
                <h1 className={styles.heroTitle}>{heroTitle}</h1>
                {isReviewCleared && (
                  <span className={styles.badgeAccent}>
                    <IconCheck size={13} />
                    <span>復習完了</span>
                  </span>
                )}
                {drillPlan.reviewCount > 0 && (
                  <span className={styles.badgeAccent}>
                    復習 {drillPlan.reviewCount}
                  </span>
                )}
                {drillPlan.newCount > 0 && (
                  <span className={styles.badgeNeutral}>
                    新出 {drillPlan.newCount}
                  </span>
                )}
                {totalInPlan > 0 && (
                  <span className={styles.minsText}>
                    約{drillPlan.estimatedMinutes}分
                  </span>
                )}
              </div>

              <div className={styles.ratioTrack} aria-hidden="true">
                {reviewPct > 0 && (
                  <div
                    className={styles.ratioReview}
                    style={{ width: `${reviewPct}%` }}
                  />
                )}
                {newPct > 0 && (
                  <div
                    className={styles.ratioNew}
                    style={{ width: `${newPct}%` }}
                  />
                )}
              </div>
            </div>

            <div className={styles.loadControl} role="group" aria-label="問題数">
              {LOAD_OPTIONS.map((count) => (
                <button
                  key={count}
                  type="button"
                  className={`${styles.loadButton} ${drillLoad === count ? styles.loadButtonActive : ""}`}
                  onClick={() => onChangeLoad(count)}
                >
                  {count}問
                </button>
              ))}
            </div>

            <div className={styles.heroFooter}>
              <button
                type="button"
                className={styles.startButton}
                disabled={totalInPlan === 0}
                onClick={onStartDailyDrill}
              >
                <span>
                  {totalInPlan > 0 ? `${totalInPlan}問をはじめる` : "問題がありません"}
                </span>
                {totalInPlan > 0 && <IconArrowRight size={16} />}
              </button>

              <div className={styles.goalRow}>
                <span className={styles.goalLabel}>今日の目標</span>
                <div className={styles.goalTrack}>
                  <div
                    className={styles.goalFill}
                    style={{ width: `${goalPct}%` }}
                  />
                </div>
                <span className={styles.goalValue}>
                  {continuity.todayCount} / {continuity.dailyGoal}
                </span>
              </div>
            </div>
          </div>

          <div className={styles.heroMascot}>
            <img src={mascotSrc} alt="フデマル" className={styles.mascotImage} />
          </div>
        </section>

        {/* 3. 下段4カード：目的別の練習メニュー（ネタバレなし・統一ラインアイコン） */}
        <section className={styles.menuGrid} aria-label="その他のメニュー">
          <button
            type="button"
            className={styles.menuCard}
            disabled={weakCount === 0}
            onClick={onStartWeakDrill}
          >
            <div className={styles.menuCardTop}>
              <span
                className={`${styles.menuIconBox} ${weakCount > 0 ? styles.menuIconDanger : ""}`}
              >
                <IconTarget size={20} />
              </span>
              <IconChevron size={16} className={styles.menuChevron} />
            </div>
            <div className={styles.menuCardBottom}>
              <span className={styles.menuTitle}>よく間違える字</span>
              <span
                className={`${styles.menuMeta} ${weakCount > 0 ? styles.menuMetaDanger : ""}`}
              >
                {weakCount}字
              </span>
            </div>
          </button>

          <button
            type="button"
            className={styles.menuCard}
            onClick={onStartNewDrill}
          >
            <div className={styles.menuCardTop}>
              <span className={`${styles.menuIconBox} ${styles.menuIconAccent}`}>
                <IconBook size={20} />
              </span>
              <IconChevron size={16} className={styles.menuChevron} />
            </div>
            <div className={styles.menuCardBottom}>
              <span className={styles.menuTitle}>新出漢字</span>
              <span className={styles.menuMeta}>
                {targetTotalCount > 0
                  ? `${targetGradesLabel} ・ ${targetLearnedCount}/${targetTotalCount}`
                  : "5問"}
              </span>
            </div>
            <div className={styles.cardProgressTrack}>
              <div
                className={styles.cardProgressFill}
                style={{ width: `${targetProgressPct}%` }}
              />
            </div>
          </button>

          <button
            type="button"
            className={styles.menuCard}
            onClick={onStartRandomDrill}
          >
            <div className={styles.menuCardTop}>
              <span className={styles.menuIconBox}>
                <IconShuffle size={20} />
              </span>
              <IconChevron size={16} className={styles.menuChevron} />
            </div>
            <div className={styles.menuCardBottom}>
              <span className={styles.menuTitle}>ランダムテスト</span>
              <span className={styles.menuMeta}>10問</span>
            </div>
          </button>

          <button
            type="button"
            className={styles.menuCard}
            onClick={onOpenFilterSettings}
          >
            <div className={styles.menuCardTop}>
              <span className={styles.menuIconBox}>
                <IconSliders size={20} />
              </span>
              <IconChevron size={16} className={styles.menuChevron} />
            </div>
            <div className={styles.menuCardBottom}>
              <span className={styles.menuTitle}>出題範囲</span>
              <span className={styles.menuMeta}>{targetGradesLabel}</span>
            </div>
          </button>
        </section>
      </main>

      {stampModalOpen && (
        <StampBookModal
          summary={continuity}
          now={now}
          onClose={() => setStampModalOpen(false)}
        />
      )}
    </div>
  );
}
