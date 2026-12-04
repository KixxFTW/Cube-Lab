import { describe, it, expect, beforeAll } from "vitest";
import {
  solvedPyraState, applyPyraMove, applyPyraAnyLabel, solvePyraState,
  scramblePyraState, pyraIsSolved, validatePyraState, buildPyraTables,
  getPyraMoveGeoms, PYRA_STATES, type PyraState,
} from "../lib/engine/pyraminxSolver";

// Deterministic PRNG (LCG) for reproducible scrambles.
function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

beforeAll(() => {
  buildPyraTables();
}, 120000);

describe("pyraminx move geometry", () => {
  it("every move has order 3", () => {
    const geoms = getPyraMoveGeoms();
    expect(geoms).toHaveLength(8);
    for (let m = 0; m < 8; m++) {
      let s = solvedPyraState();
      s = applyPyraMove(s, m);
      s = applyPyraMove(s, m);
      s = applyPyraMove(s, m);
      expect(pyraIsSolved(s)).toBe(true);
    }
  });

  it("every move flips an even number of edges", () => {
    const geoms = getPyraMoveGeoms();
    for (let m = 0; m < 8; m++) {
      const g = geoms[m];
      // Count positions whose flipDelta changes orientation for a flipped input.
      // A move flips edge at src if flipDelta[src][0] !== 0.
      let flips = 0;
      for (let p = 0; p < 6; p++) {
        if (g.dst[p] !== p && g.flipDelta[p][0] === 1) flips++;
      }
      expect(flips % 2).toBe(0);
    }
  });

  it("BFS table covers exactly 933,120 states", () => {
    expect(PYRA_STATES).toBe(933120);
  });
});

describe("pyraminx solver", () => {
  it("solves 200 random scrambles; edge+center part at most 11 moves", () => {
    const rand = lcg(12345);
    let totalMoves = 0;
    let totalEdgeCenter = 0;
    const t0 = performance.now();
    for (let i = 0; i < 200; i++) {
      const { state } = scramblePyraState(20 + (i % 10), rand);
      const res = solvePyraState(state);
      expect("error" in res).toBe(false);
      if ("error" in res) continue;
      expect(res.edgeCenterMoves).toBeLessThanOrEqual(11);
      totalEdgeCenter += res.edgeCenterMoves;
      totalMoves += res.moves.length;
      // Apply solution and verify solved.
      let cur = state;
      for (const label of res.moves) cur = applyPyraAnyLabel(cur, label);
      expect(pyraIsSolved(cur)).toBe(true);
    }
    const ms = performance.now() - t0;
    // eslint-disable-next-line no-console
    console.log(`pyraminx: 200 scrambles in ${ms.toFixed(1)}ms, avg total ${(totalMoves / 200).toFixed(2)} moves, avg edge+center ${(totalEdgeCenter / 200).toFixed(2)}`);
  }, 120000);

  it("a state with one tip turned solves with exactly one tip move", () => {
    const s = solvedPyraState();
    const tipped = applyPyraAnyLabel(s, "u"); // turn tip U once
    expect(tipped.to[0]).toBe(1);
    const res = solvePyraState(tipped);
    expect("error" in res).toBe(false);
    if ("error" in res) return;
    // Edges/centers already solved -> only tip moves.
    expect(res.edgeCenterMoves).toBe(0);
    expect(res.moves).toHaveLength(1);
    expect(res.moves[0]).toBe("u'");
    let cur = tipped;
    for (const label of res.moves) cur = applyPyraAnyLabel(cur, label);
    expect(pyraIsSolved(cur)).toBe(true);
  });

  it("rejects an odd edge permutation with a plain-language message", () => {
    const s = solvedPyraState();
    // Swap two edge pieces -> odd permutation.
    const bad: PyraState = { ...s, perm: [1, 0, 2, 3, 4, 5] };
    const err = validatePyraState(bad);
    expect(err).toBeTruthy();
    expect(err).toMatch(/impossible/i);
    const res = solvePyraState(bad);
    expect("error" in res).toBe(true);
  });

  it("rejects an odd number of flipped edges", () => {
    const s = solvedPyraState();
    const bad: PyraState = { ...s, flip: [1, 0, 0, 0, 0, 0] };
    const err = validatePyraState(bad);
    expect(err).toBeTruthy();
    expect(err).toMatch(/flipped/i);
  });
});
