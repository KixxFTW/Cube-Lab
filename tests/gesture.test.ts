import { describe, it, expect } from "vitest";
import { commitTurn, commitTarget } from "../lib/dragMath";

/**
 * Mirrors the Cube3D gesture state machine:
 * pointerdown creates a turn (committed=false), pointerup commits once,
 * pointercancel/lostpointercapture cancel with no commit.
 */
function simulateGesture(accRad: number, cancel = false) {
  const t = { committed: false };
  let moves = 0;
  const release = () => {
    if (t.committed) return; // one commit per gesture
    t.committed = true;
    if (cancel) return;
    const turns = commitTurn(accRad);
    if (turns !== 0) moves++;
  };
  // pointerup + pointercancel + lostpointercapture can all fire for one gesture
  release();
  release();
  release();
  return moves;
}

describe("one commit per gesture", () => {
  it("40 degree drag adds exactly one move", () => {
    expect(simulateGesture((40 * Math.PI) / 180)).toBe(1);
  });

  it("drag past 90 degrees adds exactly one move", () => {
    expect(simulateGesture((120 * Math.PI) / 180)).toBe(1);
  });

  it("drag under 26 degrees adds none", () => {
    expect(simulateGesture((10 * Math.PI) / 180)).toBe(0);
  });

  it("pointercancel adds none", () => {
    expect(simulateGesture((80 * Math.PI) / 180, true)).toBe(0);
  });

  it("commit target is always a multiple of 90 degrees", () => {
    for (const deg of [30, 40, 80, 100, 170, 200]) {
      const turns = commitTurn((deg * Math.PI) / 180);
      expect(commitTarget(turns) % (Math.PI / 2)).toBeCloseTo(0, 10);
    }
  });
});

describe("animate:false queue applies exactly once", () => {
  it("instant item is not re-applied while waiting for render", () => {
    // Mirrors page.tsx applyQueued: queueRef is sliced synchronously
    // so a second tick before React re-renders sees an empty queue.
    const queueRef = { current: [{ id: 1, animate: false as const }] };
    let applies = 0;
    const tick = () => {
      if (queueRef.current.length === 0) return; // tick's empty guard
      const item = queueRef.current[0];
      if (item.animate === false) {
        applies++;
        queueRef.current = queueRef.current.slice(1); // synchronous, like applyQueued
      }
    };
    tick(); // frame 1
    tick(); // frame 2 (before React re-render)
    expect(applies).toBe(1);
    expect(queueRef.current.length).toBe(0);
  });
});
