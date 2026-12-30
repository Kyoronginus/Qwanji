import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import type React from "react";
import styles from "./SegmentedControl.module.css";

export interface SegmentedOption<T extends string | number> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string | number> {
  options: ReadonlyArray<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  role?: "group" | "tablist";
  fullWidth?: boolean;
  className?: string;
}

interface DragState {
  pointerId: number;
  startX: number;
  isDragging: boolean;
  grabOffset: number;
  thumbLeft: number;
  thumbWidth: number;
  previewIndex: number;
  suppressNextClick: boolean;
}

const DRAG_THRESHOLD_PX = 4;

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  ariaLabel,
  role = "group",
  fullWidth = false,
  className,
}: SegmentedControlProps<T>) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const thumbRef = useRef<HTMLSpanElement | null>(null);
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const hasMountedRef = useRef(false);
  const dragRef = useRef<DragState | null>(null);

  const activeIndex = Math.max(
    0,
    options.findIndex((opt) => opt.value === value)
  );

  const placeThumb = useCallback((left: number, width: number, animate: boolean) => {
    const thumb = thumbRef.current;
    if (!thumb) return;
    const useTransition = animate && !prefersReducedMotion();
    thumb.style.transition = useTransition
      ? "transform 220ms cubic-bezier(0.22, 1, 0.36, 1), width 220ms cubic-bezier(0.22, 1, 0.36, 1)"
      : "none";
    thumb.style.transform = `translateX(${left}px)`;
    thumb.style.width = `${width}px`;
    thumb.style.opacity = "1";
  }, []);

  const syncThumbToIndex = useCallback(
    (index: number, animate: boolean) => {
      const btn = buttonRefs.current[index];
      if (!btn) return;
      placeThumb(btn.offsetLeft, btn.offsetWidth, animate);
    },
    [placeThumb]
  );

  useLayoutEffect(() => {
    const shouldAnimate = hasMountedRef.current;
    syncThumbToIndex(activeIndex, shouldAnimate);
    hasMountedRef.current = true;
  }, [activeIndex, options, syncThumbToIndex]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      if (dragRef.current?.isDragging) return;
      syncThumbToIndex(activeIndex, false);
    });
    ro.observe(track);
    return () => ro.disconnect();
  }, [activeIndex, syncThumbToIndex]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    const track = trackRef.current;
    const activeBtn = buttonRefs.current[activeIndex];
    if (!track || !activeBtn) return;

    const rect = track.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const thumbLeft = activeBtn.offsetLeft;
    const thumbWidth = activeBtn.offsetWidth;
    const onActiveThumb = localX >= thumbLeft && localX <= thumbLeft + thumbWidth;

    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      isDragging: false,
      grabOffset: onActiveThumb ? localX - thumbLeft : thumbWidth / 2,
      thumbLeft,
      thumbWidth,
      previewIndex: activeIndex,
      suppressNextClick: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const track = trackRef.current;
    const thumb = thumbRef.current;
    if (!drag || drag.pointerId !== e.pointerId || !track || !thumb) return;

    if (!drag.isDragging) {
      if (Math.abs(e.clientX - drag.startX) < DRAG_THRESHOLD_PX) return;
      drag.isDragging = true;
      track.setPointerCapture(e.pointerId);
      thumb.dataset.dragging = "true";
    }

    const firstBtn = buttonRefs.current[0];
    const lastBtn = buttonRefs.current[options.length - 1];
    if (!firstBtn || !lastBtn) return;

    const rect = track.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const rawCenter = localX - drag.grabOffset + drag.thumbWidth / 2;

    let closestIdx = drag.previewIndex;
    let closestDist = Infinity;
    for (let i = 0; i < options.length; i++) {
      const btn = buttonRefs.current[i];
      if (!btn) continue;
      const center = btn.offsetLeft + btn.offsetWidth / 2;
      const dist = Math.abs(rawCenter - center);
      if (dist < closestDist) {
        closestDist = dist;
        closestIdx = i;
      }
    }

    const targetBtn = buttonRefs.current[closestIdx];
    const targetWidth = targetBtn ? targetBtn.offsetWidth : drag.thumbWidth;
    const minLeft = firstBtn.offsetLeft;
    const maxLeft = lastBtn.offsetLeft + lastBtn.offsetWidth - targetWidth;
    const clampedLeft = Math.max(
      minLeft,
      Math.min(maxLeft, localX - drag.grabOffset)
    );

    drag.previewIndex = closestIdx;
    drag.thumbLeft = clampedLeft;
    drag.thumbWidth = targetWidth;
    placeThumb(clampedLeft, targetWidth, false);
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const track = trackRef.current;
    const thumb = thumbRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const wasDragging = drag.isDragging;
    const targetIndex = drag.previewIndex;

    if (wasDragging && track && track.hasPointerCapture(e.pointerId)) {
      track.releasePointerCapture(e.pointerId);
    }
    if (thumb) {
      delete thumb.dataset.dragging;
    }

    if (wasDragging) {
      drag.isDragging = false;
      drag.suppressNextClick = true;
      syncThumbToIndex(targetIndex, true);
      const nextOption = options[targetIndex];
      if (nextOption && nextOption.value !== value) {
        onChange(nextOption.value);
      }
      queueMicrotask(() => {
        if (dragRef.current) {
          dragRef.current.suppressNextClick = false;
        }
      });
    } else {
      dragRef.current = null;
    }
  };

  const handleClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (dragRef.current?.suppressNextClick) {
      e.preventDefault();
      e.stopPropagation();
      dragRef.current = null;
    }
  };

  return (
    <div
      ref={trackRef}
      role={role}
      aria-label={ariaLabel}
      className={`${styles.track} ${fullWidth ? styles.fullWidth : ""} ${
        className ?? ""
      }`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      onClickCapture={handleClickCapture}
    >
      <span ref={thumbRef} className={styles.thumb} aria-hidden="true" />
      {options.map((opt, idx) => {
        const isActive = opt.value === value;
        return (
          <button
            key={String(opt.value)}
            ref={(el) => {
              buttonRefs.current[idx] = el;
            }}
            type="button"
            role={role === "tablist" ? "tab" : undefined}
            aria-selected={role === "tablist" ? isActive : undefined}
            aria-pressed={role === "group" ? isActive : undefined}
            className={`${styles.button} ${isActive ? styles.buttonActive : ""}`}
            onClick={() => {
              if (!isActive) onChange(opt.value);
            }}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
