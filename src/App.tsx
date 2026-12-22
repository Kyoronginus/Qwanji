import { useEffect, useState } from "react";
import { KanjiCanvas } from "./components/KanjiCanvas";
import { matchKanji } from "./core/matcher";
import type { MatchResult } from "./core/matcher";
import type { KanjiStrokes, Point } from "./core/types";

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
  const [result, setResult] = useState<MatchResult | null>(null);
  const [penOnly, setPenOnly] = useState(false);

  useEffect(() => {
    fetch("/data/strokes/sample.json")
      .then((res) => res.json())
      .then((data: Record<string, KanjiStrokes>) => {
        const list = Object.keys(data);
        setDict(data);
        setChars(list);
        if (list.length > 0) setSelectedChar(list[0]);
      });
  }, []);

  const handleSelectChar = (char: string) => {
    setSelectedChar(char);
    setStrokes([]);
    setResult(null);
  };

  const handleCheck = () => {
    const target = dict[selectedChar];
    if (!target) return;
    setResult(matchKanji(strokes, target.strokes));
  };

  return (
    <main
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "16px",
        padding: "24px",
      }}
    >
      <h1 style={{ margin: 0, fontSize: "20px" }}>Qwanji - 判定検証</h1>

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

      {/* key に selectedChar を渡すことで、漢字切替時にキャンバス内部の ref も綺麗に初期化される */}
      <KanjiCanvas
        key={selectedChar}
        size={300}
        penOnly={penOnly}
        onStrokesChange={(next) => {
          setStrokes(next);
          setResult(null);
        }}
      />

      <button
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          handleCheck();
        }}
        onClick={(e) => {
          if (e.detail === 0) handleCheck();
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

      {result && (
        <div
          style={{
            padding: "12px 16px",
            borderRadius: "8px",
            background: "var(--color-surface)",
            border: "1px solid var(--color-border)",
            textAlign: "center",
          }}
        >
          <div style={{ fontSize: "18px", fontWeight: 700 }}>
            {result.passed ? "⭕ 正解" : "❌ 不正解"}（スコア: {result.score}）
          </div>
          {result.reason && (
            <div style={{ fontSize: "14px", color: "#dc2626", marginTop: "4px" }}>
              {formatReason(result)}
            </div>
          )}
          {result.reason !== "stroke_count_mismatch" && result.reason !== "empty" && (
            <div style={{ fontSize: "12px", color: "var(--color-muted)", marginTop: "4px" }}>
              平均距離: {result.avgDistance} / 最大画距離: {result.maxStrokeDistance}
            </div>
          )}
          {!result.passed && (
            <div style={{ fontSize: "56px", marginTop: "8px", lineHeight: 1.1 }}>
              {selectedChar}
            </div>
          )}
        </div>
      )}
    </main>
  );
}
