import { useEffect, useState } from "react";
import type { Database } from "sql.js";
import { KanjiCanvas } from "../components/KanjiCanvas";
import { ProblemView } from "../components/ProblemView";
import { formatGradeLabel, formatRelativeDue } from "../core/format";
import { decideRating, scheduleKanjiReview } from "../core/srs";
import type { AppSettings, InkPoint, KanjiStrokes, Point, Problem } from "../core/types";
import { vibrateLight, vibrateSuccess } from "../platform/haptics";
import { judgeKanji } from "../platform/judge";
import type { JudgeResult } from "../platform/judge";
import type { SqliteStudyRepository } from "../platform/repository";
import { saveDbBytes } from "../platform/sqlite";
import styles from "./StudyPage.module.css";

const CANVAS_SIZE = 220;

interface StudyPageProps {
  db: Database;
  repo: SqliteStudyRepository;
  problems: Problem[];
  refDict: Record<string, KanjiStrokes>;
  mlKitReady: boolean;
  settings: AppSettings;
  modeLabel: string;
  onBackHome: () => void;
  onSessionComplete: () => void;
}

export function StudyPage({
  db,
  repo,
  problems,
  refDict,
  mlKitReady,
  settings,
  modeLabel,
  onBackHome,
  onSessionComplete,
}: StudyPageProps) {
  const [index, setIndex] = useState(0);
  const [penOnly, setPenOnly] = useState(settings.penOnlyMode);
  const [showGuide, setShowGuide] = useState(settings.showGuide);
  const [strokesMap, setStrokesMap] = useState<Record<number, Point[][]>>({});
  const [inkMap, setInkMap] = useState<Record<number, InkPoint[][]>>({});
  const [results, setResults] = useState<JudgeResult[] | null>(null);
  const [overriddenSet, setOverriddenSet] = useState<Record<number, boolean>>({});
  const [duePreviews, setDuePreviews] = useState<string[]>([]);

  const problem = problems[index];

  // 判定結果や手動上書きが変わるたびに、FSRS が計算する次回復習予定をプレビュー表示
  useEffect(() => {
    if (!results) return;
    let cancelled = false;
    const now = Date.now();

    Promise.all(
      results.map(async (res, pos) => {
        const overridden = Boolean(overriddenSet[pos]);
        const finalPassed = res.passed || overridden;
        const rating = decideRating(finalPassed, res.score, overridden);
        const prevCard = repo.getCard(res.char);
        const nextCard = await scheduleKanjiReview(res.char, prevCard, rating, now);
        return formatRelativeDue(nextCard.due, now);
      })
    ).then((labels) => {
      if (!cancelled) setDuePreviews(labels);
    });

    return () => {
      cancelled = true;
    };
  }, [results, overriddenSet, repo]);

  const handleCheckAll = async () => {
    const judged = await Promise.all(
      problem.targetKanjis.map((char, pos) =>
        judgeKanji({
          expectedChar: char,
          strokes: strokesMap[pos] ?? [],
          inkStrokes: inkMap[pos] ?? [],
          canvasSize: CANVAS_SIZE,
          refDict,
          mlKitReady,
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
  };

  const toggleOverride = (pos: number) => {
    vibrateLight();
    setOverriddenSet((prev) => ({ ...prev, [pos]: !prev[pos] }));
  };

  const handleSaveAndNext = async () => {
    if (!results) return;
    const now = Date.now();

    for (let pos = 0; pos < results.length; pos++) {
      const res = results[pos];
      const overridden = Boolean(overriddenSet[pos]);
      const finalPassed = res.passed || overridden;
      const rating = decideRating(finalPassed, res.score, overridden);
      const prevCard = repo.getCard(res.char);
      const nextCard = await scheduleKanjiReview(res.char, prevCard, rating, now);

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
    }

    await saveDbBytes(db);
    if (index + 1 >= problems.length) {
      onSessionComplete();
      return;
    }
    setIndex((i) => i + 1);
    setStrokesMap({});
    setInkMap({});
    setResults(null);
    setOverriddenSet({});
    setDuePreviews([]);
  };

  return (
    <main className={styles.page}>
      <header className={styles.topBar}>
        <button
          type="button"
          className={styles.backButton}
          onPointerDown={(e) => {
            e.preventDefault();
            onBackHome();
          }}
          onClick={(e) => {
            if (e.detail === 0) onBackHome();
          }}
        >
          ← ホーム
        </button>
        <div className={styles.progressMeta}>
          <span className={styles.modeBadge}>{modeLabel}</span>
          <span>{formatGradeLabel(problem.grade)}</span>
          <span>
            {index + 1} / {problems.length}
          </span>
        </div>
      </header>

      <ProblemView problem={problem} revealed={results !== null} />

      <div className={styles.toggles}>
        <label className={styles.toggleLabel}>
          <input
            type="checkbox"
            checked={penOnly}
            onChange={(e) => setPenOnly(e.target.checked)}
          />
          ペン専用
        </label>
        <label className={styles.toggleLabel}>
          <input
            type="checkbox"
            checked={showGuide}
            onChange={(e) => setShowGuide(e.target.checked)}
          />
          薄いお手本ガイド
        </label>
      </div>

      <div className={styles.canvasRow}>
        {problem.targetKanjis.map((char, pos) => {
          const res = results?.[pos];
          const overridden = Boolean(overriddenSet[pos]);
          const finalPassed = res ? res.passed || overridden : null;

          return (
            <div key={`${problem.id}-${pos}`} className={styles.slot}>
              <KanjiCanvas
                size={CANVAS_SIZE}
                penOnly={penOnly}
                guideChar={showGuide ? char : undefined}
                onStrokesChange={(next) => {
                  setStrokesMap((prev) => ({ ...prev, [pos]: next }));
                }}
                onInkChange={(next) => {
                  setInkMap((prev) => ({ ...prev, [pos]: next }));
                }}
              />

              {res && (
                <div className={styles.resultBox}>
                  <div className={finalPassed ? styles.resultPassed : styles.resultFailed}>
                    {finalPassed ? "⭕ 正解" : "❌ 不正解"}
                    {overridden ? "（手動）" : ""}
                  </div>
                  <div className={styles.detailText}>{res.detail}</div>
                  {duePreviews[pos] && (
                    <div className={styles.duePreview}>次回復習: {duePreviews[pos]}</div>
                  )}
                  {!res.passed && (
                    <>
                      <div className={styles.answerChar}>{char}</div>
                      <button
                        type="button"
                        className={`${styles.overrideButton} ${overridden ? styles.overrideActive : ""}`}
                        onPointerDown={(e) => {
                          e.preventDefault();
                          toggleOverride(pos);
                        }}
                        onClick={(e) => {
                          if (e.detail === 0) toggleOverride(pos);
                        }}
                      >
                        {overridden ? "手動正解を取消" : "正解扱いにする"}
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {!results ? (
        <button
          type="button"
          className={styles.primaryButton}
          onPointerDown={(e) => {
            e.preventDefault();
            void handleCheckAll();
          }}
          onClick={(e) => {
            if (e.detail === 0) void handleCheckAll();
          }}
        >
          まとめて判定
        </button>
      ) : (
        <button
          type="button"
          className={`${styles.primaryButton} ${styles.nextButton}`}
          onPointerDown={(e) => {
            e.preventDefault();
            void handleSaveAndNext();
          }}
          onClick={(e) => {
            if (e.detail === 0) void handleSaveAndNext();
          }}
        >
          {index + 1 >= problems.length ? "記録して完了" : "記録して次へ"}
        </button>
      )}
    </main>
  );
}
