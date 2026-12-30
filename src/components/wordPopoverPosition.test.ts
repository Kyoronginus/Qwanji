import { describe, expect, it } from "vitest";
import {
  computeWordPopoverPosition,
  POPOVER_CARET_WIDTH,
  POPOVER_EDGE_PAD,
  POPOVER_GAP,
  POPOVER_RADIUS,
} from "./wordPopoverPosition";

describe("computeWordPopoverPosition", () => {
  const viewport = { width: 1024, height: 768 };
  const popoverSize = { width: 352, height: 104 };

  it("prefers upward placement when there is enough space above", () => {
    const anchor = {
      top: 260,
      bottom: 292,
      left: 440,
      right: 540,
      width: 100,
      height: 32,
    };

    const layout = computeWordPopoverPosition(anchor, popoverSize, viewport);

    expect(layout.placement).toBe("above");
    expect(layout.top).toBe(260 - popoverSize.height - POPOVER_GAP);
    expect(layout.left).toBe(Math.round(490 - popoverSize.width / 2));
    expect(layout.caretLeft).toBe(
      Math.round(popoverSize.width / 2 - POPOVER_CARET_WIDTH / 2)
    );
  });

  it("auto-flips downward when top room is insufficient and bottom room is larger", () => {
    const anchor = {
      top: 72,
      bottom: 132,
      left: 400,
      right: 600,
      width: 200,
      height: 60,
    };

    const layout = computeWordPopoverPosition(anchor, popoverSize, viewport);

    expect(layout.placement).toBe("below");
    expect(layout.top).toBe(132 + POPOVER_GAP);
  });

  it("stays upward when neither side fits cleanly and top room >= bottom room", () => {
    const shortViewport = { width: 800, height: 220 };
    const anchor = {
      top: 100,
      bottom: 130,
      left: 350,
      right: 450,
      width: 100,
      height: 30,
    };

    const layout = computeWordPopoverPosition(
      anchor,
      popoverSize,
      shortViewport
    );

    expect(layout.placement).toBe("above");
    expect(layout.top).toBe(POPOVER_EDGE_PAD);
  });

  it("clamps horizontally near left and right edges while keeping caret inside corner radius", () => {
    const leftAnchor = {
      top: 300,
      bottom: 332,
      left: 6,
      right: 26,
      width: 20,
      height: 32,
    };
    const leftLayout = computeWordPopoverPosition(
      leftAnchor,
      popoverSize,
      viewport
    );
    expect(leftLayout.left).toBe(POPOVER_EDGE_PAD);
    expect(leftLayout.caretLeft).toBe(POPOVER_RADIUS);

    const rightAnchor = {
      top: 300,
      bottom: 332,
      left: 998,
      right: 1018,
      width: 20,
      height: 32,
    };
    const rightLayout = computeWordPopoverPosition(
      rightAnchor,
      popoverSize,
      viewport
    );
    expect(rightLayout.left).toBe(
      viewport.width - popoverSize.width - POPOVER_EDGE_PAD
    );
    expect(rightLayout.caretLeft).toBe(
      popoverSize.width - POPOVER_RADIUS - POPOVER_CARET_WIDTH
    );
  });
});
