import { useEffect, useState } from "react";
import type { Database } from "sql.js";
import { Fudemaru } from "../components/Fudemaru";
import type { FudemaruMood } from "../components/Fudemaru";
import {
  IconArrowRight,
  IconCheck,
  IconClose,
  IconEye,
  IconRetry,
  IconPen,
} from "../components/Icons";
import { KanjiCanvas } from "../components/KanjiCanvas";
import { WordPopover } from "../components/WordPopover";
import { formatRelativeDue } from "../core/format";
import { formatLevelLabel, gradeToDefaultKankenLevel } from "../core/scope";
import { decideRating, scheduleKanjiReview } from "../core/srs";
import type {
  AppSettings,
  InkPoint,
  KanjiStrokes,
  Point,
  Problem,
  SessionItemResult,
  SessionProblemCharResult,
  SessionProblemResult,
  SessionSummary,
} from "../core/types";
import { vibrateLight, vibrateSuccess } from "../platform/haptics";
import { judgeKanji } from "../platform/judge";
import type { JudgeResult } from "../platform/judge";
import type { SqliteStudyRepository } from "../platform/repository";
import { flushPendingSave, saveDbBytes, scheduleSaveDb } from "../platform/sqlite";
import styles from "./StudyPage.module.css";

interface StudyPageProps {
  db: Database;
  repo: SqliteStudyRepository;
  problems: Problem[];
  refDict: Record<string, KanjiStrokes>;
  mlKitReady: boolean;
  settings: AppSettings;
  modeLabel: string;
  requestedCount: number;
  recordSrs?: boolean;
  onBackHome: () => void;
  onSessionComplete: (summary: SessionSummary) => void;
}

function useViewportSize() {
  const [size, setSize] = useState(() => ({
    w: window.innerWidth,
    h: window.innerHeight,
  }));

  useEffect(() => {
    const onResize = () => {
      setSize({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  return size;
}

export function StudyPage({
  db,
  repo,
  problems,
  refDict,
  mlKitReady,
  settings,
  modeLabel,
  requestedCount,
  recordSrs = true,
  onBackHome,
  onSessionComplete,
}: StudyPageProps) {
  const viewport = useViewportSize();
  const [startedAt] = useState(() => Date.now());
  const [testSessionId] = useState(() => crypto.randomUUID());
  const [index, setIndex] = useState(0);
  const [penOnly, setPenOnly] = useState(settings.penOnlyMode);
  const [showGuide, setShowGuide] = useState(settings.showGuide);
  const [hintAnchor, setHintAnchor] = useState<HTMLElement | null>(null);
  const [strokesMap, setStrokesMap] = useState<Record<number, Point[][]>>({});
  const [inkMap, setInkMap] = useState<Record<number, InkPoint[][]>>({});
  const [results, setResults] = useState<JudgeResult[] | null>(null);
  const [overriddenSet, setOverriddenSet] = useState<Record<number, boolean>>({});
  const [duePreviews, setDuePreviews] = useState<string[]>([]);
  const [sessionItems, setSessionItems] = useState<SessionItemResult[]>([]);
  const [sessionProblems, setSessionProblems] = useState<SessionProblemResult[]>([]);
  const [isJudging, setIsJudging] = useState(false);
  // 「もう一度」で練習し直す場合、最初の判定結果を記録用として保持する
  const [firstAttempt, setFirstAttempt] = useState<{
    results: JudgeResult[];
    overridden: Record<number, boolean>;
  } | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  const problem = problems[index];
  const charCount = problem.targetKanjis.length;
  const isPortrait = viewport.h > viewport.w;
  const isGrid2x2 = isPortrait && charCount >= 4;
  const rows = isGrid2x2 ? 2 : 1;
  const cols = isGrid2x2 ? 2 : charCount;
  const canvasGap = viewport.w < 720 ? 16 : isPortrait ? (cols >= 3 ? 16 : 22) : 28;

  // デバイスの縦横比に合わせて1画面に収まるキャンバスサイズを算出（スクロール防止）
  const perRowChrome = 82;
  const maxByHeight = Math.floor(
    (viewport.h - 274 - rows * perRowChrome - (rows - 1) * canvasGap) / rows
  );
  const maxByWidth = Math.floor(
    (viewport.w - 48 - Math.max(0, cols - 1) * canvasGap) / Math.max(1, cols)
  );
  const maxCap = isPortrait ? (charCount <= 2 ? 336 : 264) : 292;
  const canvasSize = Math.max(152, Math.min(maxCap, maxByHeight, maxByWidth));
  const stageWidth =
    cols === 1
      ? Math.max(460, canvasSize)
      : Math.max(isPortrait ? 520 : 0, cols * canvasSize + (cols - 1) * canvasGap);

  const isReviewProblem = problem.targetKanjis.some(
    (ch) => repo.getCard(ch) !== null
  );

  const finalResults = results
    ? results.map((res, pos) => ({
        res,
        overridden: Boolean(overriddenSet[pos]),
        finalPassed: res.passed || Boolean(overriddenSet[pos]),
      }))
    : null;

  const allPassed = finalResults
    ? finalResults.every((item) => item.finalPassed)
    : false;
  // 「もう一度」の練習で正解した状態（記録は最初の不正解のまま）
  const practicePassed = Boolean(firstAttempt) && allPassed;
  const failedChars = finalResults
    ? finalResults.filter((item) => !item.finalPassed).map((item) => item.res.char)
    : [];

  const recordResults = firstAttempt?.results ?? results;
  const recordOverridden = firstAttempt?.overridden ?? overriddenSet;

  // 判定結果・手動上書きが変わるたびに次回復習間隔をプレビュー計算（記録対象モードのみ）
  useEffect(() => {
    if (!recordResults || !recordSrs) return;
    let cancelled = false;
    const now = Date.now();

    Promise.all(
      recordResults.map(async (res, pos) => {
        const overridden = Boolean(recordOverridden[pos]);
        const finalPassed = res.passed || overridden;
        const prevCard = repo.getCard(res.char);
        const rating = decideRating(finalPassed, res.score, overridden, {
          isFirstTime: prevCard === null,
          fastTrackKnown: settings.fastTrackKnown,
        });
        const nextCard = await scheduleKanjiReview(res.char, prevCard, rating, now, {
          reviewPace: settings.reviewPace,
          maxReviewIntervalDays: settings.maxReviewIntervalDays,
          enableFuzz: true,
        });
        return formatRelativeDue(nextCard.due, now);
      })
    ).then((labels) => {
      if (!cancelled) setDuePreviews(labels);
    });

    return () => {
      cancelled = true;
    };
  }, [
    recordResults,
    recordOverridden,
    recordSrs,
    repo,
    settings.fastTrackKnown,
    settings.reviewPace,
    settings.maxReviewIntervalDays,
  ]);

  // 未記入のまま押した場合もそのまま「未記入（不正解）」として判定・答え合わせへ進む
  const handleJudge = async () => {
    if (isJudging) return;
    setHintAnchor(null);
    setIsJudging(true);
    try {
      const judged = await Promise.all(
        problem.targetKanjis.map((char, pos) =>
          judgeKanji({
            expectedChar: char,
            strokes: strokesMap[pos] ?? [],
            inkStrokes: inkMap[pos] ?? [],
            canvasSize,
            refDict,
            mlKitReady,
            strictness: settings.judgeStrictness,
          })
        )
      );
      setResults(judged);
      setOverriddenSet({});
      if (judged.every((r) => r.passed)) {
        vibrateSuccess();
      } else {
        vibrateLight();
      }
    } finally {
      setIsJudging(false);
    }
  };

  const toggleOverride = (pos: number) => {
    vibrateLight();
    setOverriddenSet((prev) => ({ ...prev, [pos]: !prev[pos] }));
  };

  const handleSaveAndNext = async () => {
    if (!recordResults) return;
    const now = Date.now();
    const addedItems: SessionItemResult[] = [];
    const charResults: SessionProblemCharResult[] = [];

    for (let pos = 0; pos < recordResults.length; pos++) {
      const res = recordResults[pos];
      const overridden = Boolean(recordOverridden[pos]);
      const finalPassed = res.passed || overridden;

      if (recordSrs) {
        const prevCard = repo.getCard(res.char);
        const rating = decideRating(finalPassed, res.score, overridden, {
          isFirstTime: prevCard === null,
          fastTrackKnown: settings.fastTrackKnown,
        });
        const nextCard = await scheduleKanjiReview(res.char, prevCard, rating, now, {
          reviewPace: settings.reviewPace,
          maxReviewIntervalDays: settings.maxReviewIntervalDays,
          enableFuzz: true,
        });

        repo.saveReview(nextCard, {
          id: crypto.randomUUID(),
          char: res.char,
          problemId: problem.id,
          reviewedAt: now,
          score: res.score,
          passed: finalPassed,
          overridden,
          rating,
        });

        const nextDueLabel = formatRelativeDue(nextCard.due, now);
        addedItems.push({
          char: res.char,
          word: problem.word,
          passed: finalPassed,
          nextDueLabel,
        });
        charResults.push({
          char: res.char,
          passed: finalPassed,
          nextDueLabel,
        });
      } else {
        repo.saveTestLog({
          id: crypto.randomUUID(),
          sessionId: testSessionId,
          char: res.char,
          problemId: problem.id,
          testedAt: now,
          score: res.score,
          passed: finalPassed,
          overridden,
        });
        addedItems.push({
          char: res.char,
          word: problem.word,
          passed: finalPassed,
          nextDueLabel: "",
        });
        charResults.push({
          char: res.char,
          passed: finalPassed,
        });
      }
    }

    const problemResult: SessionProblemResult = {
      problemId: problem.id,
      word: problem.word,
      reading: problem.reading,
      definition: problem.definition,
      vocabTier: problem.vocabTier,
      chars: charResults,
      allPassed: charResults.every((ch) => ch.passed),
    };

    const nextSessionItems = [...sessionItems, ...addedItems];
    const nextSessionProblems = [...sessionProblems, problemResult];

    if (index + 1 >= problems.length) {
      await saveDbBytes(db);
      const passedChars = nextSessionItems.filter((it) => it.passed).length;
      const passedProblems = nextSessionProblems.filter((p) => p.allPassed).length;
      onSessionComplete({
        modeLabel,
        requestedCount,
        problemCount: problems.length,
        passedProblems,
        passedChars,
        totalChars: nextSessionItems.length,
        durationMs: now - startedAt,
        isTestMode: !recordSrs,
        items: nextSessionItems,
        problemResults: nextSessionProblems,
      });
      return;
    }

    // 途中問題では UI 遷移を止めずバックグラウンドでまとめて保存する
    scheduleSaveDb(db);
    setSessionItems(nextSessionItems);
    setSessionProblems(nextSessionProblems);
    setIndex((i) => i + 1);
    setStrokesMap({});
    setInkMap({});
    setShowGuide(settings.showGuide);
    setHintAnchor(null);
    setResults(null);
    setOverriddenSet({});
    setDuePreviews([]);
    setFirstAttempt(null);
  };

  // 不正解扱いのまま、ひらがな出題に戻ってその場で練習し直す
  const handleRetry = () => {
    if (!results) return;
    vibrateLight();
    setFirstAttempt((prev) => prev ?? { results, overridden: overriddenSet });
    setResults(null);
    setOverriddenSet({});
    setStrokesMap({});
    setInkMap({});
    setHintAnchor(null);
    setRetryKey((k) => k + 1);
  };

  const mascotMood: FudemaruMood = !results
    ? "glasses"
    : allPassed
      ? "happy"
      : "sad";

  const progressPct = Math.round(
    ((results ? index + 1 : index) / Math.max(1, problems.length)) * 100
  );

  const handleBackHome = () => {
    void flushPendingSave();
    onBackHome();
  };

  return (
    <div className={styles.page}>
      {/* Top Progress Bar */}
      <header className={styles.topBar}>
        <button
          type="button"
          className={styles.closeButton}
          aria-label="ホームへ戻る"
          onPointerDown={(e) => {
            if (e.pointerType === "mouse" && e.button !== 0) return;
            e.preventDefault();
            handleBackHome();
          }}
          onClick={(e) => {
            if (e.detail === 0) handleBackHome();
          }}
        >
          <IconClose size={20} />
        </button>

        <div className={styles.progressTrack}>
          <div className={styles.progressFill} style={{ width: `${progressPct}%` }} />
        </div>

        <span className={styles.progressCount}>
          {index + 1} / {problems.length}
        </span>
      </header>

      {/* Center Stage */}
      <main className={styles.center}>
        <div
          className={styles.stageColumn}
          style={{ width: `min(${stageWidth}px, 100%)` }}
        >
          {/* Prompt Row */}
          <div className={styles.promptRow}>
            <Fudemaru
              key={`${problem.id}-${mascotMood}`}
              mood={mascotMood}
              className={styles.mascot}
            />
            <section className={styles.promptCard} aria-label="問題文">
              <div className={styles.promptMeta}>
                {formatLevelLabel(
                  problem.kankenLevel ??
                    gradeToDefaultKankenLevel(problem.grade)
                )}{" "}
                ・{" "}
                {recordSrs
                  ? isReviewProblem
                    ? "復習"
                    : "新出"
                  : "力だめし（復習対象外）"}
              </div>
              <div className={styles.promptSentence}>
                <span>{problem.sentenceBefore}</span>
                {!results ? (
                  problem.definition ? (
                    <button
                      type="button"
                      className={`${styles.readingHighlight} ${styles.targetHintButton} ${hintAnchor ? styles.targetHintButtonActive : ""}`}
                      aria-expanded={hintAnchor !== null}
                      aria-controls={hintAnchor ? "study-word-popover" : undefined}
                      onClick={(e) => {
                        const target = e.currentTarget;
                        setHintAnchor((prev) => (prev ? null : target));
                      }}
                    >
                      {problem.reading}
                    </button>
                  ) : (
                    <span className={styles.readingHighlight}>{problem.reading}</span>
                  )
                ) : problem.definition ? (
                  <button
                    type="button"
                    className={`${styles.revealedTarget} ${styles.targetHintButton} ${hintAnchor ? styles.targetHintButtonActive : ""}`}
                    aria-expanded={hintAnchor !== null}
                    aria-controls={hintAnchor ? "study-word-popover" : undefined}
                    onClick={(e) => {
                      const target = e.currentTarget;
                      setHintAnchor((prev) => (prev ? null : target));
                    }}
                  >
                    {problem.targetKanjis.map((ch, pos) => {
                      const ok = !practicePassed && (finalResults?.[pos]?.finalPassed ?? false);
                      return (
                        <span
                          key={`${problem.id}-rev-${pos}`}
                          className={ok ? styles.charPass : styles.charFail}
                        >
                          {ch}
                        </span>
                      );
                    })}
                  </button>
                ) : (
                  <span className={styles.revealedTarget}>
                    {problem.targetKanjis.map((ch, pos) => {
                      const ok = !practicePassed && (finalResults?.[pos]?.finalPassed ?? false);
                      return (
                        <span
                          key={`${problem.id}-rev-${pos}`}
                          className={ok ? styles.charPass : styles.charFail}
                        >
                          {ch}
                        </span>
                      );
                    })}
                  </span>
                )}
                <span>{problem.sentenceAfter}</span>
              </div>
              {problem.definition && (
                <WordPopover
                  key={`${problem.id}-${results ? "after" : "before"}`}
                  id="study-word-popover"
                  anchorEl={hintAnchor}
                  word={results ? problem.word : undefined}
                  reading={problem.reading}
                  definition={problem.definition}
                  tier={problem.vocabTier}
                  onClose={() => setHintAnchor(null)}
                />
              )}
            </section>
          </div>

          {/* Kanji Canvases (Always clearable/editable so user can practice right on the canvas after a mistake) */}
          <div
            className={`${styles.canvasRow} ${isGrid2x2 ? styles.canvasGrid2x2 : ""}`}
            style={{ gap: `${canvasGap}px` }}
          >
            {problem.targetKanjis.map((char, pos) => {
              const item = finalResults?.[pos];
              const canvasStatus = !item || practicePassed
                ? "idle"
                : item.finalPassed
                  ? "correct"
                  : "wrong";
              const strokeCountMeta = refDict[char]?.strokes.length;

              return (
                <div key={`${problem.id}-${pos}-${retryKey}`} className={styles.canvasSlot}>
                  <KanjiCanvas
                    size={canvasSize}
                    penOnly={penOnly}
                    guideChar={showGuide ? char : undefined}
                    status={canvasStatus}
                    onStrokesChange={(next) => {
                      setStrokesMap((prev) => ({ ...prev, [pos]: next }));
                    }}
                    onInkChange={(next) => {
                      setInkMap((prev) => ({ ...prev, [pos]: next }));
                    }}
                  />

                  <div className={styles.slotFeedback}>
                    {item ? (
                      item.finalPassed ? (
                        <div className={styles.feedbackInline}>
                          <span
                            className={`${styles.duePill} ${practicePassed ? styles.duePillNeutral : ""}`}
                          >
                            {recordSrs
                              ? `次回 ${duePreviews[pos] ?? "計算中"}${item.overridden ? "（手動）" : ""}`
                              : `正解${item.overridden ? "（手動）" : ""}`}
                          </span>
                          {item.overridden && !item.res.passed && (
                            <button
                              type="button"
                              className={styles.overrideLink}
                              onClick={() => toggleOverride(pos)}
                            >
                              取消
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className={styles.feedbackInline}>
                          <span className={styles.answerPill}>
                            正答：{char}
                            {strokeCountMeta ? `（${strokeCountMeta}画）` : ""}
                          </span>
                          {!firstAttempt && (
                            <button
                              type="button"
                              className={styles.overrideLink}
                              onClick={() => toggleOverride(pos)}
                            >
                              正解扱いにする
                            </button>
                          )}
                        </div>
                      )
                    ) : (
                      <span className={styles.feedbackSpacer} aria-hidden="true" />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </main>

      {/* Bottom Action / Feedback Bar */}
      {!results ? (
        <footer className={styles.footerBar}>
          <div className={styles.footerLeft}>
            <button
              type="button"
              className={`${styles.toolButton} ${penOnly ? styles.toolButtonActive : ""}`}
              onClick={() => setPenOnly((v) => !v)}
            >
              <IconPen size={15} />
              <span>ペン専用</span>
            </button>
          </div>

          <button
            type="button"
            className={styles.judgeButton}
            disabled={isJudging}
            onClick={() => {
              void handleJudge();
            }}
          >
            {isJudging ? "判定中..." : "判定する"}
          </button>
        </footer>
      ) : allPassed ? (
        <footer
          className={`${styles.footerBar} ${practicePassed ? styles.footerPractice : styles.footerSuccess}`}
        >
          <div className={styles.feedbackTitleGroup}>
            <span
              className={`${styles.feedbackIconPass} ${practicePassed ? styles.feedbackIconPractice : ""}`}
            >
              <IconCheck size={20} />
            </span>
            <div>
              <div className={styles.feedbackTitlePass}>
                {practicePassed
                  ? "練習で正解"
                  : charCount > 1
                    ? `${charCount}文字とも正解`
                    : "正解"}
              </div>
              {!practicePassed && (
                <div className={styles.feedbackSubPass}>「{problem.word}」</div>
              )}
            </div>
          </div>

          <button
            type="button"
            className={styles.judgeButton}
            onClick={() => {
              void handleSaveAndNext();
            }}
          >
            <span>{index + 1 >= problems.length ? "結果を見る" : "次へ進む"}</span>
            <IconArrowRight size={16} />
          </button>
        </footer>
      ) : (
        <footer className={`${styles.footerBar} ${styles.footerDanger}`}>
          <div className={styles.feedbackTitleGroup}>
            <span className={styles.feedbackIconFail}>
              <IconClose size={20} />
            </span>
            <div>
              <div className={styles.feedbackTitleFail}>
                「{failedChars.join("・")}」が不正解
              </div>
              <div className={styles.feedbackSubFail}>
                キャンバスを消して練習できます
              </div>
            </div>
          </div>

          <div className={styles.footerActions}>
            <button
              type="button"
              aria-label="薄いお手本"
              title="薄いお手本"
              className={`${styles.guideToggleButton} ${showGuide ? styles.guideToggleActive : ""}`}
              onClick={() => setShowGuide((v) => !v)}
            >
              <IconEye size={18} />
            </button>

            <button
              type="button"
              className={styles.guideToggleButton}
              aria-label="もう一度"
              title="もう一度"
              onClick={handleRetry}
            >
              <IconRetry size={18} />
            </button>

            <button
              type="button"
              className={styles.dangerNextButton}
              onClick={() => {
                void handleSaveAndNext();
              }}
            >
              {index + 1 >= problems.length ? "結果を見る" : "次へ進む"}
            </button>
          </div>
        </footer>
      )}
    </div>
  );
}
