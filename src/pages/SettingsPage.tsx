import { useEffect, useRef, useState } from "react";
import type React from "react";
import { IconCheck, IconDownload, IconUpload } from "../components/Icons";
import { LicensesModal } from "../components/LicensesModal";
import { SegmentedControl } from "../components/SegmentedControl";
import { Sidebar } from "../components/Sidebar";
import type { NavTab } from "../components/Sidebar";
import { formatLevelLabel, sortLevels } from "../core/scope";
import { previewReviewIntervals } from "../core/srs";
import type { ReviewIntervalPreview } from "../core/srs";
import type {
  AppSettings,
  BacklogOrder,
  GradeProgress,
  JudgeStrictness,
  MaxReviewIntervalDays,
  NewKanjiOrder,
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

const NEW_KANJI_ORDER_OPTIONS: Array<{ value: NewKanjiOrder; label: string }> = [
  { value: "balanced", label: "段階均等" },
  { value: "random", label: "ランダム" },
  { value: "easiest_first", label: "易しい順" },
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
  const [licensesOpen, setLicensesOpen] = useState(false);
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

  const toggleLevel = (level: number) => {
    const exists = settings.targetGrades.includes(level);
    // 最低1区分は残す
    if (exists && settings.targetGrades.length <= 1) return;
    const nextLevels = sortLevels(
      exists
        ? settings.targetGrades.filter((g) => g !== level)
        : [...settings.targetGrades, level]
    );
    void onUpdateSettings({ ...settings, targetGrades: nextLevels });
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

          {/* Card 1: 出題する学年・段階 */}
          <section className={styles.card}>
            <div className={styles.cardHead}>
              <h2 className={styles.cardTitle}>出題する学年・段階</h2>
              <p className={styles.cardSub}>
                「今日の学習」や「新出漢字」で出題する範囲を複数選択できます（最低1つ）。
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
                    onClick={() => toggleLevel(gp.grade)}
                  >
                    <div className={styles.gradeCardTop}>
                      <span className={styles.gradeName}>
                        {formatLevelLabel(gp.grade)}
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

            <div className={`${styles.settingList} ${styles.settingListDivided}`}>
              <div className={styles.settingRow}>
                <div className={styles.settingText}>
                  <div className={styles.settingLabel}>新出漢字の出題順</div>
                  <div className={styles.settingDesc}>
                    複数段階を選んだときの出題順です。「段階均等」は各段階からバランスよく混ぜ、「ランダム」は範囲全体から抽選、「易しい順」は低学年から1段階ずつ進めます。
                  </div>
                </div>
                <SegmentedControl
                  ariaLabel="新出漢字の出題順"
                  value={settings.newKanjiOrder}
                  onChange={(newKanjiOrder) => {
                    void onUpdateSettings({
                      ...settings,
                      newKanjiOrder,
                    });
                  }}
                  options={NEW_KANJI_ORDER_OPTIONS}
                />
              </div>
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
                <SegmentedControl
                  ariaLabel="復習のペース"
                  value={settings.reviewPace}
                  onChange={(reviewPace) => {
                    void onUpdateSettings({
                      ...settings,
                      reviewPace,
                    });
                  }}
                  options={REVIEW_PACE_OPTIONS}
                />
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
                <SegmentedControl
                  ariaLabel="復習が溜まったときの優先順"
                  value={settings.backlogOrder}
                  onChange={(backlogOrder) => {
                    void onUpdateSettings({
                      ...settings,
                      backlogOrder,
                    });
                  }}
                  options={BACKLOG_ORDER_OPTIONS}
                />
              </div>

              <div className={styles.settingRow}>
                <div className={styles.settingText}>
                  <div className={styles.settingLabel}>定着した字の最長間隔</div>
                  <div className={styles.settingDesc}>
                    何度も正解した漢字を最長どこまで空けるか決めます。長くするほど1日あたりの復習総量が減ります。
                  </div>
                </div>
                <SegmentedControl
                  ariaLabel="定着した字の最長間隔"
                  value={settings.maxReviewIntervalDays}
                  onChange={(maxReviewIntervalDays) => {
                    void onUpdateSettings({
                      ...settings,
                      maxReviewIntervalDays,
                    });
                  }}
                  options={MAX_INTERVAL_OPTIONS}
                />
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
                <SegmentedControl
                  ariaLabel="1日の目標文字数"
                  value={settings.dailyGoal}
                  onChange={(dailyGoal) => {
                    void onUpdateSettings({ ...settings, dailyGoal });
                  }}
                  options={DAILY_GOAL_OPTIONS.map((goal) => ({
                    value: goal,
                    label: `${goal}字`,
                  }))}
                />
              </div>

              <div className={styles.settingRow}>
                <div className={styles.settingText}>
                  <div className={styles.settingLabel}>
                    めずらしい熟語・固有名詞を控える
                  </div>
                  <div className={styles.settingDesc}>
                    文語・専門語・地名などの癖のある熟語を出題対象から外し、日常語・一般語を中心に出題します（他に熟語がない漢字のみ例外）。
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.excludeRareVocab}
                  aria-label="めずらしい熟語・固有名詞を控える"
                  className={`${styles.toggleSwitch} ${
                    settings.excludeRareVocab ? styles.toggleSwitchOn : ""
                  }`}
                  onClick={() => {
                    void onUpdateSettings({
                      ...settings,
                      excludeRareVocab: !settings.excludeRareVocab,
                    });
                  }}
                >
                  <span className={styles.toggleThumb} />
                </button>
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
                <SegmentedControl
                  ariaLabel="手書き判定の厳しさ"
                  value={settings.judgeStrictness}
                  onChange={(judgeStrictness) => {
                    void onUpdateSettings({
                      ...settings,
                      judgeStrictness,
                    });
                  }}
                  options={STRICTNESS_OPTIONS}
                />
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
          </section>

          <footer className={styles.pageFooter}>
            <span>Qwanji</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              className={styles.footerLink}
              onClick={() => setLicensesOpen(true)}
            >
              Open Source Licenses
            </button>
          </footer>
        </div>
      </main>

      {licensesOpen && (
        <LicensesModal onClose={() => setLicensesOpen(false)} />
      )}
    </div>
  );
}
