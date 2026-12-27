import { useCallback, useEffect, useRef, useState } from "react";
import type React from "react";
import type { InkPoint, Point } from "../core/types";
import { IconTrash, IconUndo } from "./Icons";
import styles from "./KanjiCanvas.module.css";

interface KanjiCanvasProps {
  size?: number;
  penOnly?: boolean;
  guideChar?: string;
  status?: "idle" | "correct" | "wrong";
  disabled?: boolean;
  hideControls?: boolean;
  onStrokesChange?: (strokes: Point[][]) => void;
  onInkChange?: (inkStrokes: InkPoint[][]) => void;
}

const LINE_WIDTH = 7;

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
  ctx.strokeStyle = "rgba(24, 60, 40, 0.09)";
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
  ctx.strokeStyle = "#183c28";
  ctx.fillStyle = "#183c28";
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
  ctx.fillStyle = "rgba(24, 60, 40, 0.13)";
  ctx.font = `${Math.round(size * 0.72)}px "Klee One", "Klee", "Hiragino Mincho ProN", "Yu Mincho", serif`;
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
  disabled = false,
  hideControls = false,
  onStrokesChange,
  onInkChange,
}: KanjiCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  // 描画中の高頻度データ（60〜120Hz）は useState ではなく useRef で持つ
  const strokesRef = useRef<InkPoint[][]>([]);
  const currentStrokeRef = useRef<InkPoint[] | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const [strokeCount, setStrokeCount] = useState(0);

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
    if (disabled) return;
    if (penOnly && e.pointerType !== "pen") return;
    if (activePointerIdRef.current !== null) return;

    e.preventDefault();

    const canvas = canvasRef.current;
    if (!canvas) return;

    canvas.setPointerCapture(e.pointerId);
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

    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const events = e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent];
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
    if (canvas && canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }

    if (currentStrokeRef.current && currentStrokeRef.current.length > 0) {
      strokesRef.current = [...strokesRef.current, currentStrokeRef.current];
      setStrokeCount(strokesRef.current.length);
      onStrokesChange?.(toNormalizedStrokes(strokesRef.current, size));
      onInkChange?.(strokesRef.current);
    }
    currentStrokeRef.current = null;
    activePointerIdRef.current = null;
    redraw();
  };

  const handleUndo = () => {
    if (disabled || strokesRef.current.length === 0) return;
    strokesRef.current = strokesRef.current.slice(0, -1);
    setStrokeCount(strokesRef.current.length);
    onStrokesChange?.(toNormalizedStrokes(strokesRef.current, size));
    onInkChange?.(strokesRef.current);
    redraw();
  };

  const handleClear = () => {
    if (disabled || strokesRef.current.length === 0) return;
    strokesRef.current = [];
    currentStrokeRef.current = null;
    setStrokeCount(0);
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
          className={`${styles.canvas} ${disabled ? styles.canvasDisabled : ""}`}
          style={{ width: size, height: size }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          onLostPointerCapture={finishStroke}
        />
      </div>

      {!hideControls && (
        <div
          className={`${styles.controls} ${strokeCount === 0 ? styles.controlsMuted : ""}`}
        >
          <button
            type="button"
            className={styles.button}
            disabled={disabled || strokeCount === 0}
            onPointerDown={(e) => {
              e.preventDefault();
              handleUndo();
            }}
            onClick={(e) => {
              if (e.detail === 0) handleUndo();
            }}
          >
            <IconUndo size={14} />
            <span>1画戻す</span>
          </button>
          <button
            type="button"
            className={styles.button}
            disabled={disabled || strokeCount === 0}
            onPointerDown={(e) => {
              e.preventDefault();
              handleClear();
            }}
            onClick={(e) => {
              if (e.detail === 0) handleClear();
            }}
          >
            <IconTrash size={14} />
            <span>消す</span>
          </button>
        </div>
      )}
    </div>
  );
}
