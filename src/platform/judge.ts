import { matchKanji } from "../core/matcher";
import type { InkPoint, KanjiStrokes, Point} from "../core/types";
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
}): Promise<JudgeResult> {
    const {
        expectedChar,
        strokes,
        inkStrokes,
        canvasSize,
        refDict,
        mlKitReady,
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
        const candidates = await recognizeWithMlKit(inkStrokes, canvasSize, canvasSize);
        const top5 = candidates.slice(0, 5);
        const idx = top5.findIndex((c)=> c.text === expectedChar);
        const rank = idx === -1 ? -1 : idx + 1;
        const passed = rank === 1;
        const score = rank === 1 ? 100 : rank > 1 ? Math.max(20, 80 - rank * 15) : 0;
        const candText = top5.map((c,i) => `${i + 1}:${c.text}`).join(" ");
        return {
            char: expectedChar,
            passed,
            score,
            engine: "mlkit",
            detail: candText || "候補なし"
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
      const detail =
    res.reason === "stroke_count_mismatch"
      ? `画数違い (${res.actualStrokes}/${res.expectedStrokes})`
      : res.reason === "shape_mismatch"
        ? `形ズレ (平均:${res.avgDistance})`
        : `スコア:${res.score}`;

    return {
        char: expectedChar,
        passed: res.passed,
        score: res.score,
        engine: "matcher",
        detail
    };
}