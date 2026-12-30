export interface RectLike {
  top: number;
  bottom: number;
  left: number;
  right: number;
  width: number;
  height: number;
}

export interface SizeLike {
  width: number;
  height: number;
}

export interface PopoverLayout {
  top: number;
  left: number;
  caretLeft: number;
  placement: "above" | "below";
}

export const POPOVER_GAP = 11;
export const POPOVER_EDGE_PAD = 12;
export const POPOVER_CARET_WIDTH = 18;
export const POPOVER_RADIUS = 14;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function computeWordPopoverPosition(
  anchorRect: RectLike,
  popoverSize: SizeLike,
  viewport: SizeLike
): PopoverLayout {
  const spaceAbove = anchorRect.top;
  const spaceBelow = viewport.height - anchorRect.bottom;
  const neededVertical = popoverSize.height + POPOVER_GAP + POPOVER_EDGE_PAD;
  const placeAbove = !(spaceAbove < neededVertical && spaceBelow > spaceAbove);

  const rawTop = placeAbove
    ? anchorRect.top - popoverSize.height - POPOVER_GAP
    : anchorRect.bottom + POPOVER_GAP;
  const maxTop = Math.max(
    POPOVER_EDGE_PAD,
    viewport.height - popoverSize.height - POPOVER_EDGE_PAD
  );
  const top = Math.round(clamp(rawTop, POPOVER_EDGE_PAD, maxTop));

  const anchorCenterX = anchorRect.left + anchorRect.width / 2;
  const rawLeft = anchorCenterX - popoverSize.width / 2;
  const maxLeft = Math.max(
    POPOVER_EDGE_PAD,
    viewport.width - popoverSize.width - POPOVER_EDGE_PAD
  );
  const left = Math.round(clamp(rawLeft, POPOVER_EDGE_PAD, maxLeft));

  const halfCaret = POPOVER_CARET_WIDTH / 2;
  const minCaretCenter = POPOVER_RADIUS + halfCaret;
  const maxCaretCenter = Math.max(
    minCaretCenter,
    popoverSize.width - POPOVER_RADIUS - halfCaret
  );
  const caretCenterLocal = clamp(
    anchorCenterX - left,
    minCaretCenter,
    maxCaretCenter
  );
  const caretLeft = Math.round(caretCenterLocal - halfCaret);

  return {
    top,
    left,
    caretLeft,
    placement: placeAbove ? "above" : "below",
  };
}
