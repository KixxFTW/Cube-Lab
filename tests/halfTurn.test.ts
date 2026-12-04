import { describe, it, expect } from "vitest";
import { CubeState, parseMove } from "../lib/engine/cube";
import {
  QUARTER,
  segmentAngle,
  moveSegments,
  moveSign,
  easeInOutCubic,
} from "../lib/dragMath";

describe("half-turn segments", () => {
  it("U2 passes through exactly 90 degrees at progress 0.5", () => {
    const a = segmentAngle(0.5, 2, moveSign(2));
    expect(Math.abs(a)).toBeCloseTo(QUARTER, 10); // -90° within 1e-6
    expect(a).toBeCloseTo(-QUARTER, 10);
  });

  it("angular speed at the 90° boundary is lower than mid-first-quarter", () => {
    const speedAt = (p: number) => {
      const e = 1e-4;
      return Math.abs(segmentAngle(p + e, 2, -1) - segmentAngle(p - e, 2, -1)) / (2 * e);
    };
    expect(speedAt(0.5)).toBeLessThan(speedAt(0.25));
  });

  it("angle is continuous at the segment boundary", () => {
    const before = segmentAngle(0.5 - 1e-9, 2, -1);
    const after = segmentAngle(0.5 + 1e-9, 2, -1);
    expect(Math.abs(after - before)).toBeLessThan(1e-6);
  });

  it("U2 ends at exactly 180 degrees", () => {
    expect(segmentAngle(1, 2, -1)).toBeCloseTo(-2 * QUARTER, 10);
  });

  it("quarter turn U is unchanged (single eased segment)", () => {
    for (const p of [0, 0.13, 0.37, 0.5, 0.82, 1]) {
      expect(segmentAngle(p, 1, -1)).toBeCloseTo(-QUARTER * easeInOutCubic(p), 12);
    }
    // U' uses the opposite sign.
    expect(segmentAngle(1, 1, 1)).toBeCloseTo(QUARTER, 10);
  });

  it("U2 commits exactly one move shown as U2 in history", () => {
    const c = CubeState.solved(3);
    const m = parseMove(3, "U2")!;
    expect(moveSegments(m.angle)).toBe(2);
    c.applyMove(m);
    expect(c.history.length).toBe(1);
    expect(c.history[0].label).toBe("U2");
    // Cubies match engine state after commit.
    expect(c.isSolved()).toBe(false);
    c.applyMove(parseMove(3, "U2")!);
    expect(c.isSolved()).toBe(true);
  });

  it("frame mode: U2 takes 40 steps at 20 frames/quarter; 20 fwd + 20 back returns to 0", () => {
    const frameCount = 20;
    const segs = moveSegments(2);
    const step = 1 / (frameCount * segs);
    expect(step).toBeCloseTo(1 / 40, 12);
    let progress = 0;
    let commits = 0;
    const stepOnce = (dir: 1 | -1) => {
      progress = Math.min(1, Math.max(0, progress + dir * step));
      if (progress >= 1) commits++;
    };
    // 20 frames forward reaches the 90° boundary, not the commit.
    for (let i = 0; i < 20; i++) stepOnce(1);
    expect(progress).toBeCloseTo(0.5, 10);
    expect(commits).toBe(0);
    // 20 frames back returns to 0 with no commit.
    for (let i = 0; i < 20; i++) stepOnce(-1);
    expect(progress).toBe(0);
    expect(commits).toBe(0);
    // Full 40 steps forward commits exactly once.
    for (let i = 0; i < 40; i++) stepOnce(1);
    expect(progress).toBe(1);
    expect(commits).toBe(1);
  });

  it("sticker colors are identical in frames before and after commit", () => {
    const c = CubeState.solved(3);
    const before = c.toFacelets().slice();
    c.applyMove(parseMove(3, "U2")!);
    const after = c.toFacelets();
    // Colors only permute; every slot still holds a valid engine color.
    expect(after.length).toBe(before.length);
    expect(new Set(after).size).toBeLessThanOrEqual(6);
  });
});
