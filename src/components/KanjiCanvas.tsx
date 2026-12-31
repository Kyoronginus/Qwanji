import { useCallback, useEffect, useRef } from "react";
import type React from "react";
import styles from "./KanjiCanvas.module.css";
import type { InkPoint, Point } from "../core/types";

interface KanjiCanvasProps {
  size?: number;
  penOnly?: boolean;
  guideChar?: string;
  status?: "idle" | "correct" | "wrong";
  onStrokesChange?: (strokes: Point[][]) => void;
  onInkChange?: (inkStrokes: InkPoint[][]) => void;
}

const LINE_WIDTH = 6;

function clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value));
}

function toNormalizedStrokes(rawStrokes: InkPoint[][], size: number): Point[][] {
  return rawStrokes.map((stroke) =>
    stroke.map((pt) => [
      Math.round(clamp((pt.x / size) * 100, 0, 100)),
      Math.round(clamp((pt.y / size) * 100, 0, 100)),
    ])
  );
}

function drawGrid(ctx: CanvasRenderingContext2D, size: number) {
  ctx.save();
  ctx.strokeStyle = "#e4e7ec";
  ctx.lineWidth = 1;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size / 2, size);
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.stroke();
  ctx.restore();
}

function drawStroke(ctx: CanvasRenderingContext2D, stroke: InkPoint[]) {
  if (stroke.length === 0) return;

  ctx.save();
  ctx.strokeStyle = "#111827";
  ctx.fillStyle = "#111827";
  ctx.lineWidth = LINE_WIDTH;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // 短い「点」（犬・主など）が消えないように円で描く
  if (stroke.length === 1) {
    ctx.beginPath();
    ctx.arc(stroke[0].x, stroke[0].y, LINE_WIDTH / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // 中点を使った2次ベジェ曲線で滑らかに補間
  ctx.beginPath();
  ctx.moveTo(stroke[0].x, stroke[0].y);
  for (let i = 1; i < stroke.length - 1; i++) {
    const midX = (stroke[i].x + stroke[i + 1].x) / 2;
    const midY = (stroke[i].y + stroke[i + 1].y) / 2;
    ctx.quadraticCurveTo(stroke[i].x, stroke[i].y, midX, midY);
  }
  const last = stroke[stroke.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
  ctx.restore();
}

function drawGuideChar(ctx: CanvasRenderingContext2D, size: number, char: string) {
  ctx.save();
  ctx.fillStyle = "rgba(28, 25, 23, 0.11)";
  ctx.font = `${Math.round(size * 0.72)}px "Klee One", "Hiragino Mincho ProN", "Yu Mincho", serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(char, size / 2, size / 2 + size * 0.03);
  ctx.restore();
}

export function KanjiCanvas({
  size = 280,
  penOnly = false,
  guideChar,
  status = "idle",
  onStrokesChange,
  onInkChange,
}: KanjiCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  // 描画中の高頻度データ（60〜120Hz）は useState ではなく useRef で持つ
  const strokesRef = useRef<InkPoint[][]>([]);
  const currentStrokeRef = useRef<InkPoint[] | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const onStrokesChangeRef = useRef(onStrokesChange);
  const onInkChangeRef = useRef(onInkChange);
  const sizeRef = useRef(size);

  useEffect(() => {
    onStrokesChangeRef.current = onStrokesChange;
    onInkChangeRef.current = onInkChange;
    sizeRef.current = size;
  }, [onStrokesChange, onInkChange, size]);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, size, size);
    drawGrid(ctx, size);
    if (guideChar) {
      drawGuideChar(ctx, size, guideChar);
    }

    for (const stroke of strokesRef.current) {
      drawStroke(ctx, stroke);
    }
    if (currentStrokeRef.current) {
      drawStroke(ctx, currentStrokeRef.current);
    }
  }, [size, guideChar]);

  // Retina / 高DPI端末（Mac・POCO Pad・iPad）で線がぼやけないように実解像度を合わせる
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    redraw();
  }, [size, redraw]);

  // 初回のお手本表示で unicode-range 分割フォントが読み込まれた直後に再描画する
  useEffect(() => {
    if (!guideChar || typeof document === "undefined" || !("fonts" in document)) {
      return;
    }
    let cancelled = false;
    const fontSize = Math.round(size * 0.72);
    document.fonts
      .load(`400 ${fontSize}px "Klee One"`, guideChar)
      .then(() => {
        if (!cancelled) redraw();
      })
      .catch(() => {
        // 読み込み失敗時はフォールバックフォントのまま表示
      });
    return () => {
      cancelled = true;
    };
  }, [guideChar, size, redraw]);

  const commitActiveStroke = useCallback(() => {
    if (currentStrokeRef.current && currentStrokeRef.current.length > 0) {
      strokesRef.current = [...strokesRef.current, currentStrokeRef.current];
      onStrokesChangeRef.current?.(
        toNormalizedStrokes(strokesRef.current, sizeRef.current)
      );
      onInkChangeRef.current?.(strokesRef.current);
    }
    currentStrokeRef.current = null;
    activePointerIdRef.current = null;
    redraw();
  }, [redraw]);

  // iPadOS WebKit のスクリブル/選択/スクロール判定やキャプチャ抜けによるロックを防ぐ
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const preventTouchDefault = (e: TouchEvent) => {
      e.preventDefault();
    };
    const onWindowPointerEnd = (e: PointerEvent) => {
      if (e.pointerId !== activePointerIdRef.current) return;
      commitActiveStroke();
    };

    canvas.addEventListener("touchstart", preventTouchDefault, { passive: false });
    canvas.addEventListener("touchmove", preventTouchDefault, { passive: false });
    window.addEventListener("pointerup", onWindowPointerEnd);
    window.addEventListener("pointercancel", onWindowPointerEnd);

    return () => {
      canvas.removeEventListener("touchstart", preventTouchDefault);
      canvas.removeEventListener("touchmove", preventTouchDefault);
      window.removeEventListener("pointerup", onWindowPointerEnd);
      window.removeEventListener("pointercancel", onWindowPointerEnd);
    };
  }, [commitActiveStroke]);

  const getLocalPoint = (
    clientX: number,
    clientY: number,
    rect: DOMRect,
    timeStamp: number
  ): InkPoint => ({
    x: clientX - rect.left,
    y: clientY - rect.top,
    t: Math.round(timeStamp),
  });

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (penOnly && e.pointerType !== "pen") return;

    // Apple Pencil は同時1本のため、前回のポインタが未終了のまま残っていれば確定して続行
    if (activePointerIdRef.current !== null) {
      if (e.pointerType !== "pen") return;
      commitActiveStroke();
    }

    e.preventDefault();

    const canvas = canvasRef.current;
    if (!canvas) return;

    // 枠外にペンがはみ出しても pointerup を受け取れるよう試みる（WebKit では失敗し得る）
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // キャプチャ不可の場合は window の pointerup/pointercancel リスナーで回収する
    }
    activePointerIdRef.current = e.pointerId;

    const rect = canvas.getBoundingClientRect();
    currentStrokeRef.current = [
      getLocalPoint(e.clientX, e.clientY, rect, e.timeStamp),
    ];
    redraw();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerId !== activePointerIdRef.current) return;
    if (!currentStrokeRef.current) return;

    e.preventDefault();

    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    // iPadOS WebKit は getCoalescedEvents() が空配列 [] を返すことがあるため length > 0 を確認
    const coalesced = e.nativeEvent.getCoalescedEvents?.();
    const events = coalesced && coalesced.length > 0 ? coalesced : [e.nativeEvent];
    for (const ev of events) {
      currentStrokeRef.current.push(
        getLocalPoint(ev.clientX, ev.clientY, rect, ev.timeStamp)
      );
    }
    redraw();
  };

  const finishStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerId !== activePointerIdRef.current) return;

    const canvas = canvasRef.current;
    if (canvas) {
      try {
        if (canvas.hasPointerCapture(e.pointerId)) {
          canvas.releasePointerCapture(e.pointerId);
        }
      } catch {
        // 既に解放済みの場合は無視
      }
    }

    commitActiveStroke();
  };

  const handleUndo = () => {
    activePointerIdRef.current = null;
    currentStrokeRef.current = null;
    if (strokesRef.current.length === 0) return;
    strokesRef.current = strokesRef.current.slice(0, -1);
    onStrokesChange?.(toNormalizedStrokes(strokesRef.current, size));
    onInkChange?.(strokesRef.current);
    redraw();
  };

  const handleClear = () => {
    activePointerIdRef.current = null;
    strokesRef.current = [];
    currentStrokeRef.current = null;
    onStrokesChange?.([]);
    onInkChange?.([]);
    redraw();
  };

  const statusClass =
    status === "correct"
      ? styles.canvasCorrect
      : status === "wrong"
        ? styles.canvasWrong
        : "";

  return (
    <div className={styles.wrapper}>
      <div
        className={`${styles.canvasBox} ${statusClass}`}
        style={{ width: size, height: size }}
      >
        <canvas
          ref={canvasRef}
          className={styles.canvas}
          style={{ width: size, height: size }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          onLostPointerCapture={finishStroke}
        />
      </div>
      <div className={styles.controls}>
        <button
          type="button"
          className={styles.button}
          onPointerDown={(e) => {
            e.preventDefault();
            handleUndo();
          }}
          onClick={(e) => {
            if (e.detail === 0) handleUndo();
          }}
        >
          1画戻す
        </button>
        <button
          type="button"
          className={styles.button}
          onPointerDown={(e) => {
            e.preventDefault();
            handleClear();
          }}
          onClick={(e) => {
            if (e.detail === 0) handleClear();
          }}
        >
          全消し
        </button>
      </div>
    </div>
  );
}