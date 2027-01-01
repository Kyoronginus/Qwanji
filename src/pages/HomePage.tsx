import { useState } from "react";
import { DrillSetupModal } from "../components/DrillSetupModal";
import type { DrillSetupMode } from "../components/DrillSetupModal";
import { Fudemaru } from "../components/Fudemaru";
import type { FudemaruMood } from "../components/Fudemaru";
import {
  IconArrowRight,
  IconBook,
  IconChevron,
  IconShuffle,
  IconSliders,
  IconTarget,
} from "../components/Icons";
import { SegmentedControl } from "../components/SegmentedControl";
import { Sidebar } from "../components/Sidebar";
import type { NavTab } from "../components/Sidebar";
import { StampBookModal } from "../components/StampBookModal";
import { formatLevelsSummary } from "../core/scope";
import type { DailyDrillPlan } from "../core/session";
import type { ContinuitySummary, StampLogEntry } from "../core/stamps";
import type { DrillLoad, GradeProgress } from "../core/types";
import type { DashboardSummary } from "../platform/repository";
import styles from "./HomePage.module.css";

interface HomePageProps {
  now: number;
  summary: DashboardSummary;
  continuity: ContinuitySummary;
  allGradeProgress: GradeProgress[];
  targetGrades: number[];
  targetLearnedCount: number;
  targetTotalCount: number;
  weakCount: number;
  drillLoad: DrillLoad;
  drillPlan: DailyDrillPlan;
  onChangeLoad: (load: DrillLoad) => void;
  onSelectTab: (tab: NavTab) => void;
  onStartDailyDrill: () => void;
  onStartWeakDrill: (count: DrillLoad) => void;
  onStartNewDrill: (grades: number[], count: DrillLoad) => void;
  onStartRandomDrill: (grades: number[], count: DrillLoad) => void;
  onOpenFilterSettings: () => void;
  loadStampLogs?: (sinceMs: number) => StampLogEntry[];
}

const LOAD_OPTIONS: DrillLoad[] = [5, 10, 20];

export function HomePage({
  now,
  summary,
  continuity,
  allGradeProgress,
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
  loadStampLogs,
}: HomePageProps) {
  const [stampModalOpen, setStampModalOpen] = useState(false);
  const [setupModalMode, setSetupModalMode] = useState<DrillSetupMode | null>(null);

  const isFresh = summary.learnedCardsCount === 0 && continuity.todayCount === 0;

  const mascotMood: FudemaruMood = isFresh
    ? "waving"
    : drillLoad === 5
      ? "glasses"
      : drillLoad === 10
        ? "book"
        : "determined";

  const heroTitle = isFresh ? "最初の学習" : "今日の学習";
  const totalInPlan = drillPlan.problems.length;
  const goalPct = Math.min(
    100,
    Math.round((continuity.todayCount / continuity.dailyGoal) * 100)
  );

  const targetGradesLabel = formatLevelsSummary(targetGrades);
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

        {/* 2. 主役カード：練習帳スプレッド（ネタバレなし） */}
        <section className={styles.heroCard} aria-label="今日の学習">
          {/* 左ページ：練習帳の表紙（見出し・内訳・フデマル） */}
          <div className={styles.heroCover}>
            <div className={styles.coverTop}>
              <h1 className={styles.heroTitle}>{heroTitle}</h1>
              <button
                type="button"
                className={styles.scopeChip}
                onClick={onOpenFilterSettings}
                aria-label={`出題範囲を変更（現在：${targetGradesLabel}）`}
              >
                <IconSliders size={13} />
                <span>{targetGradesLabel}</span>
                <IconChevron size={13} className={styles.scopeChipChevron} />
              </button>
            </div>

            <div className={styles.coverBottom}>
              <div className={styles.breakdownRow}>
                <div className={styles.breakdownItem}>
                  <span className={styles.breakdownLabel}>復習</span>
                  <span
                    className={`${styles.breakdownValue} ${
                      drillPlan.reviewCount > 0 ? styles.breakdownAccent : ""
                    }`}
                  >
                    {drillPlan.reviewCount}
                    <span className={styles.breakdownUnit}>問</span>
                  </span>
                </div>

                <div className={styles.breakdownDivider} />

                <div className={styles.breakdownItem}>
                  <span className={styles.breakdownLabel}>新出</span>
                  <span className={styles.breakdownValue}>
                    {drillPlan.newCount}
                    <span className={styles.breakdownUnit}>問</span>
                  </span>
                </div>

                {totalInPlan > 0 && (
                  <>
                    <div className={styles.breakdownDivider} />
                    <div className={styles.breakdownItem}>
                      <span className={styles.breakdownLabel}>目安</span>
                      <span className={styles.breakdownValue}>
                        {drillPlan.estimatedMinutes}
                        <span className={styles.breakdownUnit}>分</span>
                      </span>
                    </div>
                  </>
                )}
              </div>

              <Fudemaru
                mood={mascotMood}
                className={styles.mascotImage}
                interactive
              />
            </div>
          </div>

          {/* 右ページ：今日の書き取り進捗＋問題数切替＋開始ボタン */}
          <div className={styles.heroAction}>
            <div className={styles.goalBlock}>
              <span className={styles.goalLabel}>今日の書き取り</span>
              <div className={styles.goalFigure}>
                {continuity.todayCount}
                <span className={styles.goalUnit}>/ {continuity.dailyGoal}字</span>
              </div>
              <div className={styles.goalTrack} aria-hidden="true">
                <div
                  className={styles.goalFill}
                  style={{ width: `${goalPct}%` }}
                />
              </div>
            </div>

            <div className={styles.actionStack}>
              <SegmentedControl
                fullWidth
                ariaLabel="問題数"
                value={drillLoad}
                onChange={onChangeLoad}
                options={LOAD_OPTIONS.map((count) => ({
                  value: count,
                  label: `${count}問`,
                }))}
              />

              <button
                type="button"
                className={styles.startButton}
                disabled={totalInPlan === 0}
                onClick={onStartDailyDrill}
              >
                <span>{totalInPlan > 0 ? "はじめる" : "問題がありません"}</span>
                {totalInPlan > 0 && <IconArrowRight size={17} />}
              </button>
            </div>
          </div>
        </section>

        {/* 3. 下段3カード：目的別の練習メニュー（ネタバレなし・統一ラインアイコン） */}
        <section className={styles.menuGrid} aria-label="その他のメニュー">
          <button
            type="button"
            className={styles.menuCard}
            onClick={() => setSetupModalMode("weak")}
          >
            <div className={styles.menuCardTop}>
              <span
                className={`${styles.menuIconBox} ${weakCount > 0 ? styles.menuIconDanger : ""}`}
              >
                <IconTarget size={20} />
              </span>
              <IconChevron size={16} className={styles.menuChevron} />
            </div>
            <div className={styles.menuCardText}>
              <div className={styles.menuCardBottom}>
                <span className={styles.menuTitle}>よく間違える字</span>
                <span
                  className={`${styles.menuMeta} ${weakCount > 0 ? styles.menuMetaDanger : ""}`}
                >
                  {weakCount}字
                </span>
              </div>
              <span className={styles.menuSub}>
                {weakCount > 0
                  ? "復習で忘れた字を誤答の多い順に再演習"
                  : "復習で間違えた字がここにたまります"}
              </span>
            </div>
          </button>

          <button
            type="button"
            className={styles.menuCard}
            onClick={() => setSetupModalMode("new")}
          >
            <div className={styles.menuCardTop}>
              <span className={`${styles.menuIconBox} ${styles.menuIconAccent}`}>
                <IconBook size={20} />
              </span>
              <IconChevron size={16} className={styles.menuChevron} />
            </div>
            <div className={styles.menuCardText}>
              <div className={styles.menuCardBottom}>
                <span className={styles.menuTitle}>新出漢字</span>
                <span className={styles.menuMeta}>
                  {targetTotalCount > 0
                    ? `${targetLearnedCount}/${targetTotalCount}`
                    : "5問"}
                </span>
              </div>
              <span className={styles.menuSub}>
                まだ学習していない字から範囲を選んで出題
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
            onClick={() => setSetupModalMode("random")}
          >
            <div className={styles.menuCardTop}>
              <span className={styles.menuIconBox}>
                <IconShuffle size={20} />
              </span>
              <IconChevron size={16} className={styles.menuChevron} />
            </div>
            <div className={styles.menuCardText}>
              <div className={styles.menuCardBottom}>
                <span className={styles.menuTitle}>力だめし</span>
                <span className={styles.menuMeta}>範囲選択</span>
              </div>
              <span className={styles.menuSub}>
                復習スケジュールに影響しない実力テスト
              </span>
            </div>
          </button>
        </section>
      </main>

      {stampModalOpen && (
        <StampBookModal
          summary={continuity}
          now={now}
          loadStampLogs={loadStampLogs}
          onClose={() => setStampModalOpen(false)}
        />
      )}

      {setupModalMode && (
        <DrillSetupModal
          mode={setupModalMode}
          allGradeProgress={allGradeProgress}
          defaultGrades={targetGrades}
          weakCount={weakCount}
          onClose={() => setSetupModalMode(null)}
          onStart={(grades, count) => {
            const mode = setupModalMode;
            setSetupModalMode(null);
            if (mode === "weak") {
              onStartWeakDrill(count);
            } else if (mode === "new") {
              onStartNewDrill(grades, count);
            } else {
              onStartRandomDrill(grades, count);
            }
          }}
        />
      )}
    </div>
  );
}
