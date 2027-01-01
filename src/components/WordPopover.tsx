import { useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import styles from "./WordPopover.module.css";
import type { VocabTier } from "../core/types";
import { VOCAB_TIER_LABELS } from "../core/vocab";
import { computeWordPopoverPosition } from "./wordPopoverPosition";

export interface WordPopoverProps {
  anchorEl: HTMLElement | null;
  word?: string;
  reading: string;
  definition: string;
  tier?: VocabTier;
  onClose: () => void;
  id?: string;
}

interface WordPopoverPortalProps extends Omit<WordPopoverProps, "anchorEl"> {
  anchorEl: HTMLElement;
}

function WordPopoverPortal({
  anchorEl,
  word,
  reading,
  definition,
  tier,
  onClose,
  id,
}: WordPopoverPortalProps) {
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const caretRef = useRef<SVGSVGElement | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useLayoutEffect(() => {
    const updatePosition = () => {
      if (!anchorEl.isConnected) {
        onCloseRef.current();
        return;
      }
      const popEl = popoverRef.current;
      const caretEl = caretRef.current;
      if (!popEl || !caretEl) return;

      const anchorRect = anchorEl.getBoundingClientRect();
      const popRect = popEl.getBoundingClientRect();
      const layout = computeWordPopoverPosition(
        anchorRect,
        { width: popRect.width, height: popRect.height },
        { width: window.innerWidth, height: window.innerHeight }
      );

      popEl.style.top = `${layout.top}px`;
      popEl.style.left = `${layout.left}px`;
      popEl.dataset.placement = layout.placement;
      popEl.dataset.ready = "true";
      caretEl.style.left = `${layout.caretLeft}px`;
    };

    updatePosition();
    window.addEventListener("resize", updatePosition);
    return () => {
      window.removeEventListener("resize", updatePosition);
    };
  }, [anchorEl, word, reading, definition]);

  useEffect(() => {
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target;
      if (!(target instanceof Node)) return;
      if (popoverRef.current?.contains(target)) return;
      if (anchorEl.contains(target)) return;
      onCloseRef.current();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onCloseRef.current();
      }
    };

    const handleScroll = (e: Event) => {
      const target = e.target;
      if (target instanceof Node && popoverRef.current?.contains(target)) {
        return;
      }
      onCloseRef.current();
    };

    document.addEventListener("pointerdown", handlePointerDown, true);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", handleScroll, true);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, [anchorEl]);

  return createPortal(
    <div
      ref={popoverRef}
      id={id}
      role="dialog"
      aria-label={word ? `${word}の意味` : `${reading}の意味`}
      className={styles.popover}
    >
      <div className={styles.inner}>
        <div className={styles.header}>
          <div className={styles.titleGroup}>
            {word ? (
              <>
                <span className={styles.word}>{word}</span>
                <span className={styles.readingSub}>{reading}</span>
              </>
            ) : (
              <span className={styles.readingOnly}>{reading}</span>
            )}
          </div>
          {tier && (
            <span className={`${styles.badge} ${styles[`badgeTier${tier}`]}`}>
              {VOCAB_TIER_LABELS[tier]}
            </span>
          )}
        </div>
        <div className={styles.divider} />
        <p className={styles.definition}>{definition}</p>
      </div>
      <svg
        ref={caretRef}
        className={styles.caret}
        width={18}
        height={10}
        viewBox="0 0 18 10"
        aria-hidden="true"
      >
        <path d="M1 0 L9 8.5 L17 0 Z" fill="var(--color-surface)" />
        <path
          d="M1 0.5 L9 8.5 L17 0.5"
          fill="none"
          stroke="rgba(0, 0, 0, 0.08)"
          strokeWidth={1}
          strokeLinejoin="round"
        />
      </svg>
    </div>,
    document.body
  );
}

export function WordPopover({
  anchorEl,
  word,
  reading,
  definition,
  tier,
  onClose,
  id,
}: WordPopoverProps) {
  if (!anchorEl) return null;
  return (
    <WordPopoverPortal
      anchorEl={anchorEl}
      word={word}
      reading={reading}
      definition={definition}
      tier={tier}
      onClose={onClose}
      id={id}
    />
  );
}
