import { useEffect, useRef, useState } from "react";
import type React from "react";
import { IconCheck, IconDownload, IconUpload } from "../components/Icons";
import { Sidebar } from "../components/Sidebar";
import type { NavTab } from "../components/Sidebar";
import { formatGradeLabel } from "../core/format";
import { previewReviewIntervals } from "../core/srs";
import type { ReviewIntervalPreview } from "../core/srs";
import type {
  AppSettings,
  BacklogOrder,
  GradeProgress,
  JudgeStrictness,
  MaxReviewIntervalDays,
  ReviewPace,
} from "../core/types";
import { exportBackupJson, parseBackupJson } from "../platform/backup";
import type { BackupPayload } from "../platform/backup";
import styles from "./SettingsPage.module.css";

const DAILY_GOAL_OPTIONS = [10, 20, 30] as const;

const STRICTNESS_OPTIONS: Array<{ value: JudgeStrictness; label: string }> = [
  { value: "standard", label: "標準" },
  { value: "lenient", label: "やや甘め" },
];

const REVIEW_PACE_OPTIONS: Array<{ value: ReviewPace; label: string }> = [
  { value: "relaxed", label: "ゆったり" },
  { value: "balanced", label: "標準" },
  { value: "strict", label: "しっかり" },
];

const BACKLOG_ORDER_OPTIONS: Array<{ value: BacklogOrder; label: string }> = [
  { value: "easiest_first", label: "思い出しやすい順" },
  { value: "oldest_first", label: "期限が古い順" },
];

const MAX_INTERVAL_OPTIONS: Array<{ value: MaxReviewIntervalDays; label: string }> = [
  { value: 90, label: "3ヶ月" },
  { value: 180, label: "6ヶ月" },
  { value: 365, label: "1年" },
];

interface SettingsPageProps {
  now: number;
  settings: AppSettings;
  dueCount: number;
  learnedCount: number;
  allGradeProgress: GradeProgress[];
  onSelectTab: (tab: NavTab) => void;
  onUpdateSettings: (next: AppSettings) => Promise<void>;
  onExportBackup: () => BackupPayload;
  onImportBackup: (payload: BackupPayload) => Promise<{
    importedCards: number;
    importedLogs: number;
  }>;
  onResetHistory: () => Promise<void>;
}

export function SettingsPage({
  now,
  settings,
  dueCount,
  learnedCount,
  allGradeProgress,
  onSelectTab,
  onUpdateSettings,
  onExportBackup,
  onImportBackup,
  onResetHistory,
}: SettingsPageProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [intervalPreview, setIntervalPreview] =
    useState<ReviewIntervalPreview | null>(null);

  useEffect(() => {
    let cancelled = false;
    previewReviewIntervals({
      reviewPace: settings.reviewPace,
      fastTrackKnown: settings.fastTrackKnown,
      maxReviewIntervalDays: settings.maxReviewIntervalDays,
    }).then((preview) => {
      if (!cancelled) setIntervalPreview(preview);
    });
    return () => {
      cancelled = true;
    };
  }, [
    settings.reviewPace,
    settings.fastTrackKnown,
    settings.maxReviewIntervalDays,
  ]);

  const toggleGrade = (grade: number) => {
    const exists = settings.targetGrades.includes(grade);
    // 最低1学年は残す
    if (exists && settings.targetGrades.length <= 1) return;
    const nextGrades = exists
      ? settings.targetGrades.filter((g) => g !== grade)
      : [...settings.targetGrades, grade].sort((a, b) => a - b);
    void onUpdateSettings({ ...settings, targetGrades: nextGrades });
  };

  const handleExport = async () => {
    setError(null);
    setStatus(null);
    try {
      const payload = onExportBackup();
      const res = await exportBackupJson(payload);
      if (res.method === "share") {
        setStatus(
          res.cancelled
            ? "バックアップ共有をキャンセルしました。"
            : `バックアップを共有しました（${res.fileName} / カード ${payload.cards.length}件 / ログ ${payload.reviewLogs.length}件）`
        );
      } else {
        setStatus(
          `バックアップを書き出しました（カード ${payload.cards.length}件 / ログ ${payload.reviewLogs.length}件）`
        );
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setError(null);
    setStatus(null);
    try {
      const text = await file.text();
      const payload = parseBackupJson(text);
      const res = await onImportBackup(payload);
      setStatus(
        `復元しました（カード ${res.importedCards}件 / ログ ${res.importedLogs}件）`
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleReset = async () => {
    const ok = window.confirm(
      "学習履歴（復習カードとログ）をすべて削除します。よろしいですか？"
    );
    if (!ok) return;
    setError(null);
    await onResetHistory();
    setStatus("学習履歴を初期化しました。");
  };

  return (
    <div className={styles.shell}>
      <Sidebar
        activeTab="settings"
        dueCount={dueCount}
        learnedCount={learnedCount}
        now={now}
        onSelectTab={onSelectTab}
      />

      <main className={styles.stage}>
        <div className={styles.content}>
          <header className={styles.header}>
            <h1 className={styles.title}>設定</h1>
          </header>

          {/* Card 1: 出題する学年範囲 */}
          <section className={styles.card}>
            <div className={styles.cardHead}>
              <h2 className={styles.cardTitle}>出題する学年範囲</h2>
              <p className={styles.cardSub}>
                「今日のドリル」や「新出漢字」で出題する学年を複数選択できます（最低1学年）。
              </p>
            </div>

            <div className={styles.gradeGrid}>
              {allGradeProgress.map((gp) => {
                const selected = settings.targetGrades.includes(gp.grade);
                return (
                  <button
                    key={gp.grade}
                    type="button"
                    aria-pressed={selected}
                    className={`${styles.gradeCard} ${
                      selected ? styles.gradeCardSelected : ""
                    }`}
                    onClick={() => toggleGrade(gp.grade)}
                  >
                    <div className={styles.gradeCardTop}>
                      <span className={styles.gradeName}>
                        {formatGradeLabel(gp.grade)}
                      </span>
                      <span
                        className={`${styles.checkBadge} ${
                          selected ? styles.checkBadgeOn : ""
                        }`}
                        aria-hidden="true"
                      >
                        {selected && <IconCheck size={12} />}
                      </span>
                    </div>
                    <div className={styles.gradeMeta}>
                      <span>{gp.total.toLocaleString()}字</span>
                      {gp.learned > 0 && (
                        <span className={styles.gradeLearned}>
                          学習済み {gp.learned}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Card 2: 復習スケジュール */}
          <section className={styles.card}>
            <div className={styles.cardHead}>
              <h2 className={styles.cardTitle}>復習スケジュール</h2>
              <p className={styles.cardSub}>
                忘れる前に再出題する間隔や、復習が溜まったときの出題順を調整できます。
              </p>
            </div>

            <div className={styles.schedulePreview} aria-live="polite">
              <div className={styles.previewLabel}>
                今の設定で正解が続いたときの間隔目安
              </div>
              <div className={styles.previewSteps}>
                <span className={styles.previewStep}>
                  <span className={styles.previewStepOrd}>1回目</span>
                  <strong>
                    {intervalPreview ? `${intervalPreview.firstDays}日後` : "—"}
                  </strong>
                </span>
                <span className={styles.previewArrow} aria-hidden="true">
                  →
                </span>
                <span className={styles.previewStep}>
                  <span className={styles.previewStepOrd}>2回目</span>
                  <strong>
                    {intervalPreview ? `${intervalPreview.secondDays}日後` : "—"}
                  </strong>
                </span>
                <span className={styles.previewArrow} aria-hidden="true">
                  →
                </span>
                <span className={styles.previewStep}>
                  <span className={styles.previewStepOrd}>3回目</span>
                  <strong>
                    {intervalPreview ? `${intervalPreview.thirdDays}日後` : "—"}
                  </strong>
                </span>
              </div>
              <div className={styles.previewNote}>
                間違えた字は 10分後 に再出題されます。同じ日に集中しないよう前後に自動で分散します。
              </div>
            </div>

            <div className={styles.settingList}>
              <div className={styles.settingRow}>
                <div className={styles.settingText}>
                  <div className={styles.settingLabel}>復習のペース</div>
                  <div className={styles.settingDesc}>
                    「ゆったり」は間隔が伸びて1日の復習量が減ります。「しっかり」は忘れにくい代わりに復習が増えます。
                  </div>
                </div>
                <div className={styles.segment} role="group" aria-label="復習のペース">
                  {REVIEW_PACE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      className={`${styles.segmentButton} ${
                        settings.reviewPace === opt.value
                          ? styles.segmentButtonActive
                          : ""
                      }`}
                      onClick={() => {
                        void onUpdateSettings({
                          ...settings,
                          reviewPace: opt.value,
                        });
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className={styles.settingRow}>
                <div className={styles.settingText}>
                  <div className={styles.settingLabel}>
                    最初から書けた漢字は間隔を広げる
                  </div>
                  <div className={styles.settingDesc}>
                    初見で1回目に正解した字はすでに書ける字として長めの間隔へ送り、苦手な字に復習枠を回します。
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.fastTrackKnown}
                  aria-label="最初から書けた漢字は間隔を広げる"
                  className={`${styles.toggleSwitch} ${
                    settings.fastTrackKnown ? styles.toggleSwitchOn : ""
                  }`}
                  onClick={() => {
                    void onUpdateSettings({
                      ...settings,
                      fastTrackKnown: !settings.fastTrackKnown,
                    });
                  }}
                >
                  <span className={styles.toggleThumb} />
                </button>
              </div>

              <div className={styles.settingRow}>
                <div className={styles.settingText}>
                  <div className={styles.settingLabel}>
                    復習が溜まったときの優先順
                  </div>
                  <div className={styles.settingDesc}>
                    数日あいて復習が溜まったとき、「思い出しやすい順」は期限超過が浅い字から出題してテンポよく復帰できます。
                  </div>
                </div>
                <div
                  className={styles.segment}
                  role="group"
                  aria-label="復習が溜まったときの優先順"
                >
                  {BACKLOG_ORDER_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      className={`${styles.segmentButton} ${
                        settings.backlogOrder === opt.value
                          ? styles.segmentButtonActive
                          : ""
                      }`}
                      onClick={() => {
                        void onUpdateSettings({
                          ...settings,
                          backlogOrder: opt.value,
                        });
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className={styles.settingRow}>
                <div className={styles.settingText}>
                  <div className={styles.settingLabel}>定着した字の最長間隔</div>
                  <div className={styles.settingDesc}>
                    何度も正解した漢字を最長どこまで空けるか決めます。長くするほど1日あたりの復習総量が減ります。
                  </div>
                </div>
                <div
                  className={styles.segment}
                  role="group"
                  aria-label="定着した字の最長間隔"
                >
                  {MAX_INTERVAL_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      className={`${styles.segmentButton} ${
                        settings.maxReviewIntervalDays === opt.value
                          ? styles.segmentButtonActive
                          : ""
                      }`}
                      onClick={() => {
                        void onUpdateSettings({
                          ...settings,
                          maxReviewIntervalDays: opt.value,
                        });
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Card 3: 学習・手書き設定 */}
          <section className={styles.card}>
            <div className={styles.cardHead}>
              <h2 className={styles.cardTitle}>学習・手書き設定</h2>
            </div>

            <div className={styles.settingList}>
              <div className={styles.settingRow}>
                <div className={styles.settingText}>
                  <div className={styles.settingLabel}>1日の目標文字数</div>
                  <div className={styles.settingDesc}>
                    スタンプ帳に本日分が押印される目標文字数です。
                  </div>
                </div>
                <div className={styles.segment} role="group" aria-label="1日の目標文字数">
                  {DAILY_GOAL_OPTIONS.map((goal) => (
                    <button
                      key={goal}
                      type="button"
                      className={`${styles.segmentButton} ${
                        settings.dailyGoal === goal ? styles.segmentButtonActive : ""
                      }`}
                      onClick={() => {
                        void onUpdateSettings({ ...settings, dailyGoal: goal });
                      }}
                    >
                      {goal}字
                    </button>
                  ))}
                </div>
              </div>

              <div className={styles.settingRow}>
                <div className={styles.settingText}>
                  <div className={styles.settingLabel}>ペン専用モード</div>
                  <div className={styles.settingDesc}>
                    スタイラス入力のみを受け付け、手のひらの誤タッチを防ぎます。
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.penOnlyMode}
                  aria-label="ペン専用モード"
                  className={`${styles.toggleSwitch} ${
                    settings.penOnlyMode ? styles.toggleSwitchOn : ""
                  }`}
                  onClick={() => {
                    void onUpdateSettings({
                      ...settings,
                      penOnlyMode: !settings.penOnlyMode,
                    });
                  }}
                >
                  <span className={styles.toggleThumb} />
                </button>
              </div>

              <div className={styles.settingRow}>
                <div className={styles.settingText}>
                  <div className={styles.settingLabel}>薄いお手本を最初から表示</div>
                  <div className={styles.settingDesc}>
                    書き取り枠に薄いお手本を重ねた状態で学習を始めます。
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.showGuide}
                  aria-label="薄いお手本を最初から表示"
                  className={`${styles.toggleSwitch} ${
                    settings.showGuide ? styles.toggleSwitchOn : ""
                  }`}
                  onClick={() => {
                    void onUpdateSettings({
                      ...settings,
                      showGuide: !settings.showGuide,
                    });
                  }}
                >
                  <span className={styles.toggleThumb} />
                </button>
              </div>

              <div className={styles.settingRow}>
                <div className={styles.settingText}>
                  <div className={styles.settingLabel}>手書き判定の厳しさ</div>
                  <div className={styles.settingDesc}>
                    「やや甘め」は認識候補の上位3位以内・形の許容幅を広げて正解にします。
                  </div>
                </div>
                <div className={styles.segment} role="group" aria-label="手書き判定の厳しさ">
                  {STRICTNESS_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      className={`${styles.segmentButton} ${
                        settings.judgeStrictness === opt.value
                          ? styles.segmentButtonActive
                          : ""
                      }`}
                      onClick={() => {
                        void onUpdateSettings({
                          ...settings,
                          judgeStrictness: opt.value,
                        });
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Card 3: データ管理・収録データ */}
          <section className={styles.card}>
            <div className={styles.cardHead}>
              <h2 className={styles.cardTitle}>データ管理</h2>
              <p className={styles.cardSub}>
                学習履歴はこの端末内の SQLite に保存されています。端末変更前に JSON 形式でバックアップできます。
              </p>
            </div>

            <div className={styles.actionRow}>
              <div className={styles.actionGroup}>
                <button
                  type="button"
                  className={styles.secondaryButton}
                  onClick={() => {
                    void handleExport();
                  }}
                >
                  <IconDownload size={15} />
                  <span>バックアップ書き出し</span>
                </button>

                <button
                  type="button"
                  className={styles.secondaryButton}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <IconUpload size={15} />
                  <span>バックアップ読み込み</span>
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json,text/plain"
                  style={{ display: "none" }}
                  onChange={(e) => {
                    void handleFileChange(e);
                  }}
                />
              </div>

              <button
                type="button"
                className={styles.dangerButton}
                onClick={() => {
                  void handleReset();
                }}
              >
                学習履歴を初期化
              </button>
            </div>

            {status && <p className={styles.statusMessage}>{status}</p>}
            {error && <p className={styles.errorMessage}>{error}</p>}

            <div className={styles.creditBlock}>
              <div className={styles.creditTitle}>収録データ・ライセンス</div>
              <p className={styles.creditText}>
                KANJIDIC2 (EDRDG, CC BY-SA 4.0) / KanjiVG (Ulrich Apel, CC BY-SA 3.0) /
                graded-vocab-ja (CC BY 4.0) / yomi-dict (Apache-2.0) / Tatoeba (CC BY 2.0)
              </p>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
