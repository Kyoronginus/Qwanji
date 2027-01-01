import { useEffect, useRef, useState } from "react";
import { WORDMARK_WHITE_SRC } from "../assets/fudemaru";
import styles from "./BootScreen.module.css";

interface BootScreenProps {
  ready: boolean;
  message?: string | null;
  onDone: () => void;
}

const FADE_OUT_MS = 230;
const FONT_WAIT_CAP_MS = 400;

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function BootScreen({ ready, message, onDone }: BootScreenProps) {
  const [fading, setFading] = useState(false);
  const onDoneRef = useRef(onDone);

  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    if (!ready) return;
    if (prefersReducedMotion()) {
      onDoneRef.current();
      return;
    }

    let cancelled = false;
    let fadeTimer: number | null = null;
    let raf1 = 0;
    let raf2 = 0;
    let fontCapTimer: number | null = null;
    let started = false;

    const startFadeOut = () => {
      if (cancelled || started) return;
      started = true;
      if (fontCapTimer !== null) {
        window.clearTimeout(fontCapTimer);
        fontCapTimer = null;
      }
      raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          if (cancelled) return;
          setFading(true);
          fadeTimer = window.setTimeout(() => {
            if (!cancelled) onDoneRef.current();
          }, FADE_OUT_MS);
        });
      });
    };

    if (typeof document !== "undefined" && document.fonts?.ready) {
      fontCapTimer = window.setTimeout(startFadeOut, FONT_WAIT_CAP_MS);
      void document.fonts.ready.then(startFadeOut, startFadeOut);
    } else {
      startFadeOut();
    }

    return () => {
      cancelled = true;
      if (fontCapTimer !== null) window.clearTimeout(fontCapTimer);
      if (fadeTimer !== null) window.clearTimeout(fadeTimer);
      if (raf1) window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [ready]);

  return (
    <div
      className={`${styles.overlay} ${fading ? styles.fadingOut : ""}`}
      role={fading ? undefined : "status"}
      aria-live={fading ? undefined : "polite"}
      aria-hidden={fading ? true : undefined}
    >
      <div className={styles.center}>
        <img
          src={WORDMARK_WHITE_SRC}
          alt="Qwanji"
          width={286}
          height={91}
          className={styles.wordmark}
        />
        <div className={styles.statusArea}>
          {!ready && (
            <div className={styles.progressTrack} aria-hidden="true">
              <div className={styles.progressBar} />
            </div>
          )}
          {!ready && message && <p className={styles.message}>{message}</p>}
        </div>
      </div>
    </div>
  );
}
