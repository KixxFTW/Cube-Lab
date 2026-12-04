import { describe, it, expect } from "vitest";
import { CubeState } from "../lib/engine/cube";
import { puzzleById } from "../lib/puzzles";
import { scramble } from "../lib/engine/scramble";

const OUTER_3 = ["U", "U'", "U2", "D", "D'", "D2", "R", "R'", "R2", "L", "L'", "L2", "F", "F'", "F2", "B", "B'", "B2"];
const OUTER_2 = ["U", "U'", "U2", "R", "R'", "R2", "F", "F'", "F2"];

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function centersOf(n: number, facelets: number[]): number[] {
  const nn = n * n;
  const mid = Math.floor(n / 2);
  return [0, 1, 2, 3, 4, 5].map((f) => facelets[f * nn + mid * n + mid]);
}

describe("scramble()", () => {
  it("throws if scrambleMoves is missing or empty", () => {
    expect(() => scramble({ id: "empty", n: 3, scrambleMoves: [] } as never, 20)).toThrow(/scrambleMoves/);
  });

  it("200 3x3 scrambles use only the 18 outer moves and never move centers", () => {
    const p = puzzleById("3x3");
    expect(p.scrambleMoves).toEqual(OUTER_3);
    for (let i = 0; i < 200; i++) {
      const moves = scramble(p, 20, mulberry32(i * 104729 + 7));
      expect(moves).toHaveLength(20);
      const c = CubeState.solved(3);
      const before = centersOf(3, c.toFacelets());
      for (const m of moves) {
        expect(OUTER_3, `bad move ${m.label} in scramble ${i}`).toContain(m.label);
        c.applyMove(m);
      }
      expect(centersOf(3, c.toFacelets())).toEqual(before);
    }
  });

  it("200 2x2 scrambles use only U R F (with ' and 2)", () => {
    const p = puzzleById("2x2");
    expect(p.scrambleMoves).toEqual(OUTER_2);
    for (let i = 0; i < 200; i++) {
      const moves = scramble(p, 20, mulberry32(i * 7919 + 13));
      expect(moves).toHaveLength(20);
      for (const m of moves) {
        expect(OUTER_2, `bad move ${m.label} in scramble ${i}`).toContain(m.label);
      }
    }
  });
});
