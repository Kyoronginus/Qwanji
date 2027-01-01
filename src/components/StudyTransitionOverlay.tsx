import { useEffect, useRef, useState } from "react";
import styles from "./StudyTransitionOverlay.module.css";

export type StudyTransitionVariant = "fly" | "fast";
export type StudyTransitionDirection = "forward" | "reverse";

interface StudyTransitionOverlayProps {
  variant: StudyTransitionVariant;
  direction?: StudyTransitionDirection;
  onMidpoint: () => void;
  onComplete: () => void;
}

const TIMING = {
  fly: { midpointMs: 235, completeMs: 550 },
  fast: { midpointMs: 165, completeMs: 430 },
} as const;

function FlyingFudemaru() {
  return (
    <svg
      viewBox="0 0 120 94"
      fill="none"
      className={styles.flyerSvg}
      aria-hidden="true"
    >
      {/* Tucked feet pointing back-right */}
      <rect
        x="74"
        y="54"
        width="14"
        height="6.5"
        rx="3.2"
        transform="rotate(14 74 54)"
        fill="#F59E0B"
      />
      <rect
        x="70"
        y="61"
        width="14"
        height="6.5"
        rx="3.2"
        transform="rotate(18 70 61)"
        fill="#E58E05"
      />

      {/* Brush tuft streaming back */}
      <g className={styles.sideTuft}>
        <path
          d="M63 18 C73 8 88 8 92 14 C89 21 75 26 62 24 Z"
          fill="#1C1917"
        />
        <path
          d="M64 19 C70 15 76 15 77 19 C73 22 67 23 63 22 Z"
          fill="#E04F33"
        />
      </g>

      {/* Pointed beak facing left */}
      <path d="M26 39 L8 45 L27 51 Z" fill="#F59E0B" />

      {/* Horizontal oval body */}
      <path
        d="M22 44 C22 25 38 15 58 15 C76 15 88 26 88 43 C88 60 75 72 56 72 C36 72 22 61 22 44 Z"
        fill="#26B85C"
      />
      {/* Belly curve */}
      <path
        d="M28 53 C36 67 60 71 76 60 C72 67 64 71 54 71 C39 71 29 63 28 53 Z"
        fill="#F8F7F4"
      />

      {/* Left-facing eye */}
      <circle cx="39" cy="39" r="9.5" fill="white" />
      <circle cx="36.2" cy="39.5" r="5" fill="#1C1917" />
      <circle cx="34.5" cy="37.2" r="2" fill="white" />

      {/* Soft cheek */}
      <ellipse cx="45" cy="51" rx="5.5" ry="3.2" fill="#F4A261" opacity="0.65" />

      {/* Flapping side wing */}
      <path
        className={styles.sideWing}
        d="M51 35 C62 18 82 14 84 22 C83 34 69 47 52 46 Z"
        fill="#1B9A4A"
      />

      {/* Subtle bright wind lines */}
      <path
        d="M96 34 H112 M92 48 H110"
        stroke="#EEF8F1"
        strokeWidth="2.8"
        strokeLinecap="round"
        opacity="0.82"
      />
    </svg>
  );
}

export function StudyTransitionOverlay({
  variant,
  direction = "forward",
  onMidpoint,
  onComplete,
}: StudyTransitionOverlayProps) {
  const [revealed, setRevealed] = useState(false);
  const onMidpointRef = useRef(onMidpoint);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onMidpointRef.current = onMidpoint;
    onCompleteRef.current = onComplete;
  });

  useEffect(() => {
    const cfg = TIMING[variant];
    let raf1 = 0;
    let raf2 = 0;
    const tMid = window.setTimeout(() => {
      onMidpointRef.current();
      raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          setRevealed(true);
        });
      });
    }, cfg.midpointMs);
    const tEnd = window.setTimeout(() => {
      onCompleteRef.current();
    }, cfg.completeMs);

    return () => {
      window.clearTimeout(tMid);
      window.clearTimeout(tEnd);
      if (raf1) window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [variant]);

  if (variant === "fast") {
    return (
      <div
        className={`${styles.overlay} ${styles.fast} ${direction === "reverse" ? styles.reverse : ""} ${revealed ? styles.overlayRevealed : ""}`}
        aria-hidden="true"
      >
        <div className={`${styles.waveLayer} ${styles.waveSage}`}>
          <svg
            className={styles.waveEdge}
            viewBox="0 0 88 400"
            preserveAspectRatio="none"
          >
            <path
              d="M88,0 L88,400 L60,400 C4,310 10,235 28,155 C44,85 18,35 60,0 Z"
              fill="#EEF8F1"
            />
          </svg>
          <div className={`${styles.waveBody} ${styles.bgSage}`} />
          <svg
            className={styles.waveEdge}
            viewBox="0 0 88 400"
            preserveAspectRatio="none"
          >
            <path
              d="M0,0 L0,400 L28,400 C84,310 78,235 60,155 C44,85 70,35 28,0 Z"
              fill="#EEF8F1"
            />
          </svg>
        </div>

        <div className={`${styles.waveLayer} ${styles.waveMainFast}`}>
          <svg
            className={styles.waveEdge}
            viewBox="0 0 88 400"
            preserveAspectRatio="none"
          >
            <path
              d="M88,0 L88,400 L60,400 C4,310 10,235 28,155 C44,85 18,35 60,0 Z"
              fill="#189848"
            />
          </svg>
          <div className={`${styles.waveBody} ${styles.bgGreen}`} />
          <svg
            className={styles.waveEdge}
            viewBox="0 0 88 400"
            preserveAspectRatio="none"
          >
            <path
              d="M0,0 L0,400 L28,400 C84,310 78,235 60,155 C44,85 70,35 28,0 Z"
              fill="#189848"
            />
          </svg>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`${styles.overlay} ${styles.fly} ${direction === "reverse" ? styles.reverse : ""} ${revealed ? styles.overlayRevealed : ""}`}
      aria-hidden="true"
    >
      <div className={`${styles.waveLayer} ${styles.waveRimmed}`}>
        <svg
          className={styles.waveEdge}
          viewBox="0 0 88 400"
          preserveAspectRatio="none"
        >
          <path
            d="M88,0 L88,400 L44,400 C-4,310 4,235 20,155 C34,85 10,35 44,0 Z"
            fill="#EEF8F1"
          />
          <path
            d="M88,0 L88,400 L62,400 C18,310 24,235 40,155 C54,85 30,35 62,0 Z"
            fill="#189848"
          />
        </svg>
        <div className={`${styles.waveBody} ${styles.bgGreen}`} />
        <svg
          className={styles.waveEdge}
          viewBox="0 0 88 400"
          preserveAspectRatio="none"
        >
          <path
            d="M0,0 L0,400 L26,400 C72,310 66,235 50,155 C36,85 60,35 26,0 Z"
            fill="#189848"
          />
        </svg>
      </div>

      <div className={styles.flyerWrap}>
        <FlyingFudemaru />
      </div>
    </div>
  );
}
