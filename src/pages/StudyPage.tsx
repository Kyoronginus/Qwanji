import { useState } from "react";
import type { Database } from "sql.js";
import { KanjiCanvas } from "../components/KanjiCanvas";
import { ProblemView } from "../components/ProblemView";
import type { InkPoint, KanjiStrokes, Point, Problem } from "../core/types";
import { judgeKanji } from "../platform/judge";
import type { JudgeResult } from "../platform/judge";
import type { SqliteStudyRepository } from "../platform/repository";
import { saveDbBytes } from "../platform/sqlite";

const CANVAS_SIZE = 220;

interface StudyPageProps {
  db: Database;
  repo: SqliteStudyRepository;
  problems: Problem[];
  refDict: Record<string, KanjiStrokes>;
  mlKitReady: boolean;
}

export function StudyPage({
  db,
  repo,
  problems,
  refDict,
  mlKitReady,
}: StudyPageProps) {
  const [index, setIndex] = useState(0);
  const [penOnly, setPenOnly] = useState(false);
  const [strokesMap, setStrokesMap] = useState<Record<number, Point[][]>>({});
  const [inkMap, setInkMap] = useState<Record<number, InkPoint[][]>>({});
  const [results, setResults] = useState<JudgeResult[] | null>(null);
  const [overriddenSet, setOverriddenSet] = useState<Record<number, boolean>>({});
  const [totalLogs, setTotalLogs] = useState(() => repo.countReviewLogs());

  const problem = problems[index % problems.length];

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
  };

  const toggleOverride = (pos: number) => {
    setOverriddenSet((prev) => ({ ...prev, [pos]: !prev[pos] }));
  };

  const handleSaveAndNext = async () => {
    if (!results) return;
    const now = Date.now();

    // 1文字単位で SQLite に保存（Step 5 でここを ts-fsrs に差し替える）
    results.forEach((res, pos) => {
      const overridden = Boolean(overriddenSet[pos]);
      const finalPassed = res.passed || overridden;
      const prevCard = repo.getCard(res.char);

      repo.saveReview(
        {
          char: res.char,
          // 仮の次回期限：正解なら1日後、不正解なら1分後
          due: now + (finalPassed ? 86_400_000 : 60_000),
          stability: prevCard?.stability ?? 1,
          difficulty: prevCard?.difficulty ?? 5,
          elapsedDays: 0,
          scheduledDays: finalPassed ? 1 : 0,
          reps: (prevCard?.reps ?? 0) + 1,
          lapses: (prevCard?.lapses ?? 0) + (finalPassed ? 0 : 1),
          state: finalPassed ? 2 : 1,
          lastReview: now,
          updatedAt: now,
        },
        {
          id: crypto.randomUUID(),
          char: res.char,
          problemId: problem.id,
          reviewedAt: now,
          score: res.score,
          passed: finalPassed,
          overridden,
          rating: finalPassed ? 3 : 1,
        }
      );
    });

    await saveDbBytes(db);
    setTotalLogs(repo.countReviewLogs());
    setIndex((i) => i + 1);
    setStrokesMap({});
    setInkMap({});
    setResults(null);
    setOverriddenSet({});
  };

  return (
    <main
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "16px",
        padding: "20px",
      }}
    >
      <div style={{ fontSize: "13px", color: "var(--color-muted)" }}>
        問題 {(index % problems.length) + 1} / {problems.length} ・ 累計ログ: {totalLogs} 件
      </div>

      <ProblemView problem={problem} revealed={results !== null} />

      <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "14px" }}>
        <input
          type="checkbox"
          checked={penOnly}
          onChange={(e) => setPenOnly(e.target.checked)}
        />
        ペン専用モード
      </label>

      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          gap: "16px",
        }}
      >
        {problem.targetKanjis.map((char, pos) => {
          const res = results?.[pos];
          const overridden = Boolean(overriddenSet[pos]);
          const finalPassed = res ? res.passed || overridden : null;

          return (
            <div
              key={`${problem.id}-${pos}`}
              style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "8px" }}
            >
              <KanjiCanvas
                size={CANVAS_SIZE}
                penOnly={penOnly}
                onStrokesChange={(next) => {
                  setStrokesMap((prev) => ({ ...prev, [pos]: next }));
                }}
                onInkChange={(next) => {
                  setInkMap((prev) => ({ ...prev, [pos]: next }));
                }}
              />

              {res && (
                <div style={{ textAlign: "center", fontSize: "14px" }}>
                  <div style={{ fontWeight: 700 }}>
                    {finalPassed ? "⭕ 正解" : "❌ 不正解"}
                    {overridden ? "（手動）" : ""}
                  </div>
                  <div style={{ fontSize: "12px", color: "var(--color-muted)" }}>
                    {res.detail}
                  </div>
                  {!res.passed && (
                    <>
                      <div style={{ fontSize: "40px", lineHeight: 1.2, margin: "4px 0" }}>
                        {char}
                      </div>
                      <button
                        type="button"
                        onPointerDown={(e) => {
                          e.preventDefault();
                          toggleOverride(pos);
                        }}
                        onClick={(e) => {
                          if (e.detail === 0) toggleOverride(pos);
                        }}
                        style={{
                          minHeight: "36px",
                          padding: "4px 10px",
                          fontSize: "12px",
                          borderRadius: "6px",
                          border: "1px solid var(--color-border)",
                          background: overridden ? "#dcfce7" : "var(--color-surface)",
                          cursor: "pointer",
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
          onPointerDown={(e) => {
            e.preventDefault();
            void handleCheckAll();
          }}
          onClick={(e) => {
            if (e.detail === 0) void handleCheckAll();
          }}
          style={{
            minHeight: "48px",
            padding: "10px 32px",
            fontSize: "16px",
            borderRadius: "8px",
            border: "none",
            background: "var(--color-accent)",
            color: "#fff",
            cursor: "pointer",
          }}
        >
          まとめて判定
        </button>
      ) : (
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            void handleSaveAndNext();
          }}
          onClick={(e) => {
            if (e.detail === 0) void handleSaveAndNext();
          }}
          style={{
            minHeight: "48px",
            padding: "10px 32px",
            fontSize: "16px",
            borderRadius: "8px",
            border: "none",
            background: "#16a34a",
            color: "#fff",
            cursor: "pointer",
          }}
        >
          記録して次へ
        </button>
      )}
    </main>
  );
}