import { useEffect, useRef } from "react";
import { WORDMARK_WHITE_SRC } from "../assets/fudemaru";
import styles from "./BootScreen.module.css";

interface BootScreenProps {
  ready: boolean;
  message?: string | null;
  onDone: () => void;
}

const FADE_OUT_MS = 230;

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function BootScreen({ ready, message, onDone }: BootScreenProps) {
  const onDoneRef = useRef(onDone);

  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    if (!ready) return;
    const delay = prefersReducedMotion() ? 0 : FADE_OUT_MS;
    const timer = window.setTimeout(() => {
      onDoneRef.current();
    }, delay);
    return () => {
      window.clearTimeout(timer);
    };
  }, [ready]);

  return (
    <div
      className={`${styles.overlay} ${ready ? styles.fadingOut : ""}`}
      role={ready ? undefined : "status"}
      aria-live={ready ? undefined : "polite"}
      aria-hidden={ready ? true : undefined}
    >
      <div className={styles.center}>
        <img src={WORDMARK_WHITE_SRC} alt="Qwanji" className={styles.wordmark} />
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
