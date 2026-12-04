import { describe, it, expect } from "vitest";
import { CubeState, parseMove } from "../lib/engine/cube";
import { CUBE_COLORS, MASKED_COLOR, colorOf, resolveTileColor } from "../lib/colors";
import { BEGINNER_STEPS } from "../lib/trainer";

const PALETTE = new Set<string>(CUBE_COLORS);

function applyAlg(facelets: number[], alg: string): number[] {
  const c = CubeState.fromFacelets(3, facelets);
  for (const tok of alg.split(/\s+/)) {
    const m = parseMove(3, tok);
    if (m) c.applyMove(m);
  }
  return c.toFacelets();
}

// Same inverse-facelets computation Learn.tsx and Trainer.tsx use for start states.
function inverseFacelets(alg: string): number[] {
  const c = CubeState.solved(3);
  const moves = alg.split(/\s+/).map((t) => parseMove(3, t)).filter((m): m is NonNullable<typeof m> => m !== null);
  for (let i = moves.length - 1; i >= 0; i--) {
    const m = moves[i];
    c.applyMove({ ...m, angle: m.angle === 2 ? 2 : 4 - m.angle });
  }
  return c.toFacelets();
}

function assertAllPalette(facelets: number[]) {
  expect(facelets).toHaveLength(54);
  for (const v of facelets) {
    const color = resolveTileColor(v);
    expect(PALETTE.has(color)).toBe(true);
    // Never the default/blank material color.
    expect(color).not.toBe(MASKED_COLOR);
    expect(color).not.toBe("#ffffff");
  }
}

describe("colorOf", () => {
  it("accepts face index, face letter and color name", () => {
    expect(colorOf(0)).toBe(CUBE_COLORS[0]);
    expect(colorOf("U")).toBe(CUBE_COLORS[0]);
    expect(colorOf("white")).toBe(CUBE_COLORS[0]);
    expect(colorOf("R")).toBe(CUBE_COLORS[1]);
    expect(colorOf("red")).toBe(CUBE_COLORS[1]);
    expect(colorOf("F")).toBe(CUBE_COLORS[2]);
    expect(colorOf("green")).toBe(CUBE_COLORS[2]);
    expect(colorOf("D")).toBe(CUBE_COLORS[3]);
    expect(colorOf("yellow")).toBe(CUBE_COLORS[3]);
    expect(colorOf("L")).toBe(CUBE_COLORS[4]);
    expect(colorOf("orange")).toBe(CUBE_COLORS[4]);
    expect(colorOf("B")).toBe(CUBE_COLORS[5]);
    expect(colorOf("blue")).toBe(CUBE_COLORS[5]);
  });

  it("throws in development for unknown values", () => {
    expect(() => colorOf(99)).toThrow(/99/);
    expect(() => colorOf("not-a-color")).toThrow(/not-a-color/);
  });
});

describe("masked stickers", () => {
  it("renders masked sentinels as dark gray", () => {
    expect(resolveTileColor(-1)).toBe(MASKED_COLOR);
    expect(resolveTileColor(null)).toBe(MASKED_COLOR);
    expect(resolveTileColor(undefined)).toBe(MASKED_COLOR);
    expect(resolveTileColor("masked")).toBe(MASKED_COLOR);
  });
});

describe("PracticeCube color pipeline", () => {
  it("scrambled state: every tile resolves to a palette color", () => {
    const scrambled = applyAlg(CubeState.solved(3).toFacelets(), "R U R' U' F R U R' U' F' D L D' L' B' R2 F2");
    assertAllPalette(scrambled);
  });

  it("Daisy start state: every tile resolves to a palette color", () => {
    const daisy = inverseFacelets(BEGINNER_STEPS[0].moves);
    assertAllPalette(daisy);
  });

  it("Learn, Train and Solve produce the same colors for the same state", () => {
    // All three tabs render the same CubeState through Cube3D + resolveTileColor.
    const state = applyAlg(CubeState.solved(3).toFacelets(), "F R U R' U' F'");
    const colors = state.map((v) => resolveTileColor(v));
    // Solve tab path: facelets -> colorOf(index) must equal resolveTileColor.
    for (let i = 0; i < state.length; i++) {
      expect(colorOf(state[i])).toBe(colors[i]);
      expect(colors[i]).toBe(CUBE_COLORS[state[i]]);
    }
  });
});
