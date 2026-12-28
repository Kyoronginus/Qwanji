import { matchKanji } from "../core/matcher";
import { filterKanjiCandidates } from "../core/ocr";
import type { InkPoint, JudgeStrictness, KanjiStrokes, Point } from "../core/types";
import { isMlKitAvailable, recognizeWithMlKit } from "./recognizer";

export interface JudgeResult {
    char: string;
    passed: boolean;
    score: number;
    engine: "mlkit" | "matcher";
    detail: string;
}

export async function judgeKanji(params: {
    expectedChar: string;
    strokes: Point[][];
    inkStrokes: InkPoint[][];
    canvasSize: number;
    refDict: Record<string, KanjiStrokes>;
    mlKitReady: boolean;
    strictness?: JudgeStrictness;
}): Promise<JudgeResult> {
    const {
        expectedChar,
        strokes,
        inkStrokes,
        canvasSize,
        refDict,
        mlKitReady,
        strictness = "standard",
    } = params;

    if (strokes.length === 0) {
        return {
            char: expectedChar,
            passed: false,
            score: 0,
            engine: isMlKitAvailable() && mlKitReady ? "mlkit" : "matcher",
            detail: "未記入",
        }
    }
    
    if (isMlKitAvailable() && mlKitReady) {
        const rawCandidates = await recognizeWithMlKit(inkStrokes, canvasSize, canvasSize);
        const kanjiCandidates = filterKanjiCandidates(rawCandidates);
        const top5 = kanjiCandidates.slice(0, 5);
        const idx = top5.findIndex((c)=> c.text === expectedChar);
        const rank = idx === -1 ? -1 : idx + 1;
        const maxRank = strictness === "lenient" ? 3 : 1;
        const passed = rank >= 1 && rank <= maxRank;
        const score = rank === 1 ? 100 : rank > 1 ? Math.max(20, 80 - rank * 15) : 0;
        const candText = top5.map((c,i) => `${i + 1}:${c.text}`).join(" ");
        return {
            char: expectedChar,
            passed,
            score,
            engine: "mlkit",
            detail: candText || "漢字候補なし"
        }
    }

    const ref = refDict[expectedChar];
    if (!ref) {
        return {
            char: expectedChar,
            passed: false,
            score: 0,
            engine: "matcher",
            detail: "お手本データ未登録",
        };
    }

    const res = matchKanji(strokes, ref.strokes);
    const passed = strictness === "lenient" ? res.passed || res.score >= 55 : res.passed;
      const detail =
    res.reason === "stroke_count_mismatch"
      ? `画数違い (${res.actualStrokes}/${res.expectedStrokes})`
      : res.reason === "shape_mismatch"
        ? `形ズレ (平均:${res.avgDistance})`
        : `スコア:${res.score}`;

    return {
        char: expectedChar,
        passed,
        score: res.score,
        engine: "matcher",
        detail
    };
}