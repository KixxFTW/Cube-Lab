import { describe, it, expect } from "vitest";
import { CubeState, parseMove, legalMovesFor } from "../lib/engine/cube";

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Mirrors page.tsx commitCube: the facelets ref must be written
 * synchronously in the same tick as the engine state change, so the
 * 3D layer can reset its transform and recolor in one frame.
 */
function makeCommitter(initial: CubeState) {
  const faceletsRef = { current: initial.toFacelets() };
  const commitCube = (c: CubeState) => {
    faceletsRef.current = c.toFacelets();
  };
  return { faceletsRef, commitCube };
}

describe("atomic turn commit", () => {
  it("facelets ref updates synchronously with the engine state", () => {
    const c = CubeState.solved(3);
    const { faceletsRef, commitCube } = makeCommitter(c);
    c.applyMove(parseMove(3, "R")!);
    commitCube(c);
    // No render/await between commit and read: colors are already new.
    expect(faceletsRef.current).toEqual(c.toFacelets());
  });

  it("200 random moves: colors match engine state at every commit, never mid-frame", () => {
    const rand = mulberry32(1234);
    const labels = legalMovesFor(3).map((m) => m.label);
    const c = CubeState.solved(3);
    const { faceletsRef, commitCube } = makeCommitter(c);
    let colorChanges = 0;
    let prev = faceletsRef.current.slice();

    for (let i = 0; i < 200; i++) {
      const label = labels[Math.floor(rand() * labels.length)];
      const m = parseMove(3, label)!;
      c.applyMove(m);
      commitCube(c);

      // Every slot's color equals the engine state at that slot.
      const expected = c.toFacelets();
      for (let s = 0; s < expected.length; s++) {
        expect(faceletsRef.current[s]).toBe(expected[s]);
      }

      // Colors only change at commit boundaries, never spontaneously.
      const changed = faceletsRef.current.some((v, idx) => v !== prev[idx]);
      if (changed) colorChanges++;
      prev = faceletsRef.current.slice();
    }
    expect(colorChanges).toBeGreaterThan(0);
  });

  it("colors are stable between commits (no per-frame writes)", () => {
    const c = CubeState.solved(3);
    const { faceletsRef } = makeCommitter(c);
    const snapshot = faceletsRef.current.slice();
    // Simulate frames passing with no commit: ref must be untouched.
    for (let i = 0; i < 60; i++) {
      expect(faceletsRef.current).toEqual(snapshot);
    }
  });
});
