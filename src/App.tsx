import { useEffect, useState } from "react";
import { KanjiCanvas } from "./components/KanjiCanvas";
import { matchKanji } from "./core/matcher";
import type { MatchResult } from "./core/matcher";
import type { InkPoint, KanjiStrokes, Point } from "./core/types";
import {
  ensureJapaneseModel,
  isMlKitAvailable,
  recognizeWithMlKit,
} from "./platform/recognizer";
import type { RecognizeCandidate } from "./platform/recognizer";

const CANVAS_SIZE = 300;

interface MlKitCheckResult {
  candidates: RecognizeCandidate[];
  rank: number; // 1始まり、候補外は -1
  passed: boolean;
}

function formatReason(result: MatchResult): string {
  switch (result.reason) {
    case "empty":
      return "文字が書かれていません";
    case "stroke_count_mismatch":
      return `画数が違います（入力 ${result.actualStrokes}画 / 正解 ${result.expectedStrokes}画）`;
    case "shape_mismatch":
      return "形やバランスが崩れています";
    default:
      return "";
  }
}

export default function App() {
  const [dict, setDict] = useState<Record<string, KanjiStrokes>>({});
  const [chars, setChars] = useState<string[]>([]);
  const [selectedChar, setSelectedChar] = useState<string>("");
  const [strokes, setStrokes] = useState<Point[][]>([]);
  const [inkStrokes, setInkStrokes] = useState<InkPoint[][]>([]);
  const [matcherResult, setMatcherResult] = useState<MatchResult | null>(null);
  const [mlKitResult, setMlKitResult] = useState<MlKitCheckResult | null>(null);
  const [mlKitStatus, setMlKitStatus] = useState<string>(
    isMlKitAvailable() ? "ML Kit モデル準備中..." : "Web環境（matcher.ts のみ有効）"
  );
  const [mlKitReady, setMlKitReady] = useState(false);
  const [mlKitError, setMlKitError] = useState<string | null>(null);
  const [penOnly, setPenOnly] = useState(false);

  const loadMlKitModel = () => {
    if (!isMlKitAvailable()) return;
    setMlKitStatus("ML Kit 日本語モデル確認・ダウンロード中...");
    setMlKitError(null);
    ensureJapaneseModel()
      .then(() => {
        setMlKitReady(true);
        setMlKitStatus("ML Kit 準備完了（オフライン認識可）");
      })
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        setMlKitReady(false);
        setMlKitStatus("ML Kit 準備失敗");
        setMlKitError(msg);
      });
  };

  useEffect(() => {
    fetch("/data/strokes/sample.json")
      .then((res) => res.json())
      .then((data: Record<string, KanjiStrokes>) => {
        const list = Object.keys(data);
        setDict(data);
        setChars(list);
        if (list.length > 0) setSelectedChar(list[0]);
      });

    loadMlKitModel();
  }, []);

  const handleSelectChar = (char: string) => {
    setSelectedChar(char);
    setStrokes([]);
    setInkStrokes([]);
    setMatcherResult(null);
    setMlKitResult(null);
    setMlKitError(null);
  };

  const handleCheck = async () => {
    const target = dict[selectedChar];
    if (target) {
      setMatcherResult(matchKanji(strokes, target.strokes));
    }

    if (isMlKitAvailable() && mlKitReady) {
      if (inkStrokes.length === 0) {
        setMlKitResult({ candidates: [], rank: -1, passed: false });
        return;
      }
      try {
        setMlKitError(null);
        const candidates = await recognizeWithMlKit(
          inkStrokes,
          CANVAS_SIZE,
          CANVAS_SIZE
        );
        const topList = candidates.slice(0, 5);
        const idx = topList.findIndex((c) => c.text === selectedChar);
        const rank = idx === -1 ? -1 : idx + 1;
        // 検証用に Top-1 一致を合格基準にしつつ、順位と Top-5 候補をすべて表示する
        setMlKitResult({
          candidates: topList,
          rank,
          passed: rank === 1,
        });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        setMlKitError(msg);
      }
    }
  };

  return (
    <main
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "14px",
        padding: "20px",
      }}
    >
      <h1 style={{ margin: 0, fontSize: "20px" }}>Qwanji - 判定検証</h1>

      <div style={{ fontSize: "12px", color: "var(--color-muted)", textAlign: "center" }}>
        {mlKitStatus}
        {isMlKitAvailable() && !mlKitReady && mlKitError && (
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              loadMlKitModel();
            }}
            onClick={(e) => {
              if (e.detail === 0) loadMlKitModel();
            }}
            style={{
              marginLeft: "8px",
              padding: "4px 8px",
              fontSize: "12px",
              borderRadius: "6px",
              border: "1px solid var(--color-border)",
              background: "var(--color-surface)",
              cursor: "pointer",
            }}
          >
            再試行
          </button>
        )}
      </div>

      {mlKitError && (
        <div style={{ fontSize: "12px", color: "#dc2626", maxWidth: "320px", wordBreak: "break-word" }}>
          ML Kit エラー: {mlKitError}
        </div>
      )}

      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", justifyContent: "center" }}>
        {chars.map((c) => (
          <button
            key={c}
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              handleSelectChar(c);
            }}
            onClick={(e) => {
              if (e.detail === 0) handleSelectChar(c);
            }}
            style={{
              minHeight: "44px",
              minWidth: "44px",
              padding: "6px 10px",
              fontSize: "18px",
              borderRadius: "6px",
              border: "1px solid var(--color-border)",
              background: c === selectedChar ? "var(--color-accent)" : "var(--color-surface)",
              color: c === selectedChar ? "#fff" : "var(--color-text)",
              cursor: "pointer",
            }}
          >
            {c}
          </button>
        ))}
      </div>

      <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "14px" }}>
        <input
          type="checkbox"
          checked={penOnly}
          onChange={(e) => setPenOnly(e.target.checked)}
        />
        ペン専用モード
      </label>

      <KanjiCanvas
        key={selectedChar}
        size={CANVAS_SIZE}
        penOnly={penOnly}
        onStrokesChange={(next) => {
          setStrokes(next);
          setMatcherResult(null);
          setMlKitResult(null);
        }}
        onInkChange={setInkStrokes}
      />

      <button
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          void handleCheck();
        }}
        onClick={(e) => {
          if (e.detail === 0) void handleCheck();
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
        判定する
      </button>

      {(mlKitResult || matcherResult) && (
        <div
          style={{
            padding: "12px 16px",
            borderRadius: "8px",
            background: "var(--color-surface)",
            border: "1px solid var(--color-border)",
            textAlign: "center",
            minWidth: "280px",
          }}
        >
          {mlKitResult && (
            <div style={{ marginBottom: matcherResult ? "10px" : 0 }}>
              <div style={{ fontSize: "18px", fontWeight: 700 }}>
                ML Kit:{" "}
                {mlKitResult.passed
                  ? "⭕ 正解（1位一致）"
                  : mlKitResult.rank > 1
                    ? `△ 候補${mlKitResult.rank}位`
                    : "❌ 不一致"}
              </div>
              <div style={{ fontSize: "14px", marginTop: "4px" }}>
                認識候補:{" "}
                {mlKitResult.candidates.length > 0
                  ? mlKitResult.candidates
                      .map((c, i) => `${i + 1}:${c.text}`)
                      .join(" / ")
                  : "なし"}
              </div>
            </div>
          )}

          {matcherResult && (
            <div
              style={{
                borderTop: mlKitResult ? "1px solid var(--color-grid)" : "none",
                paddingTop: mlKitResult ? "8px" : 0,
              }}
            >
              <div style={{ fontSize: mlKitResult ? "13px" : "18px", fontWeight: 700 }}>
                ハンガリー法: {matcherResult.passed ? "⭕ 正解" : "❌ 不正解"}（スコア:{" "}
                {matcherResult.score}）
              </div>
              {matcherResult.reason && (
                <div style={{ fontSize: "12px", color: "#dc2626", marginTop: "2px" }}>
                  {formatReason(matcherResult)}
                </div>
              )}
              {matcherResult.reason !== "stroke_count_mismatch" &&
                matcherResult.reason !== "empty" && (
                  <div style={{ fontSize: "12px", color: "var(--color-muted)", marginTop: "2px" }}>
                    平均距離: {matcherResult.avgDistance} / 最大画距離:{" "}
                    {matcherResult.maxStrokeDistance}
                  </div>
                )}
            </div>
          )}

          {((mlKitResult && !mlKitResult.passed) ||
            (!mlKitResult && matcherResult && !matcherResult.passed)) && (
            <div style={{ fontSize: "56px", marginTop: "8px", lineHeight: 1.1 }}>
              {selectedChar}
            </div>
          )}
        </div>
      )}
    </main>
  );
}
