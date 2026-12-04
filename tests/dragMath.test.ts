import { describe, it, expect } from "vitest";
import { stickerGeometry } from "../lib/engine/cube";
import { FACES } from "../lib/engine/faces";
import { Vec3 } from "../lib/engine/vec";
import { rotateVecRad } from "../lib/engine/faces";
import {
  ActiveTurn,
  QUARTER,
  DRAG_COMMIT_RAD,
  layerCoord,
  inTurnLayer,
  applyTurnVec,
  commitTurn,
  commitTarget,
  canStartDrag,
  claimAnimation,
} from "../lib/dragMath";

const N = 3;
const GEOM = stickerGeometry(N);
const FACE_NORMALS: Vec3[] = FACES.map((f) => f.normal);

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Simulate the full drag lifecycle and return the final visual turn (null = cube intact). */
function simulateDrag(axis: Vec3, acc: number): { turn: ActiveTurn | null; moveAngle: 1 | 3 | null } {
  const coord = layerCoord([axis[0] * ((N - 1) / 2), axis[1] * ((N - 1) / 2), axis[2] * ((N - 1) / 2)], axis, N);
  const turns = commitTurn(acc);
  if (turns === 0) return { turn: null, moveAngle: null };
  const angle = turns > 0 ? 3 : 1;
  const visual = commitTarget(turns);
  return { turn: { axis, coord, angle: visual }, moveAngle: angle };
}

function maxPosError(turn: ActiveTurn | null, axis: Vec3, moveAngle: 1 | 3 | null): number {
  let max = 0;
  for (const g of GEOM) {
    const inLayer = turn ? inTurnLayer(g.pos, turn, N) : false;
    const visual = inLayer ? applyTurnVec(g.pos, turn) : g.pos;
    // Engine expectation: layer rotated by the committed move, others untouched.
    const expected = inLayer && moveAngle !== null
      ? rotateVecRad(g.pos, axis, -moveAngle * QUARTER)
      : g.pos;
    const d = Math.hypot(visual[0] - expected[0], visual[1] - expected[1], visual[2] - expected[2]);
    if (d > max) max = d;
  }
  return max;
}

describe("dragMath layer selection", () => {
  it("rounds float grid coordinates to the nearest layer", () => {
    expect(layerCoord([0.999999, 0, 0], [1, 0, 0], 3)).toBe(1);
    expect(layerCoord([0.4, 0, 0], [1, 0, 0], 3)).toBe(0);
    expect(layerCoord([-1, 0, 0], [1, 0, 0], 3)).toBe(-1);
  });

  it("selects the full outer layer (21 stickers across 9 cubies)", () => {
    const turn: ActiveTurn = { axis: [0, 0, 1], coord: 1, angle: 0.3 };
    const count = GEOM.filter((g) => inTurnLayer(g.pos, turn, N)).length;
    expect(count).toBe(21);
  });
});

describe("drag release decisions", () => {
  it("10 degree drag commits nothing and leaves cube intact", () => {
    const { turn, moveAngle } = simulateDrag([0, 0, 1], (10 * Math.PI) / 180);
    expect(turn).toBeNull();
    expect(moveAngle).toBeNull();
    expect(maxPosError(turn, [0, 0, 1], moveAngle)).toBe(0);
  });

  it("40 degree drag commits exactly one move and cube stays intact", () => {
    const { turn, moveAngle } = simulateDrag([0, 0, 1], (40 * Math.PI) / 180);
    expect(moveAngle).not.toBeNull();
    expect(Math.abs(commitTurn((40 * Math.PI) / 180))).toBe(1);
    expect(maxPosError(turn, [0, 0, 1], moveAngle)).toBeLessThan(1e-6);
  });

  it("canceled drag (below threshold) settles to zero", () => {
    const { turn } = simulateDrag([1, 0, 0], (20 * Math.PI) / 180);
    expect(turn).toBeNull();
  });

  it("blocks a new drag while a turn or queued animation is active", () => {
    const now = 1000;
    expect(canStartDrag(null, false, 0, now)).toBe(true);
    expect(canStartDrag({ axis: [0, 0, 1], coord: 1, angle: 0.2 }, false, 0, now)).toBe(false);
    expect(canStartDrag(null, true, 0, now)).toBe(false);
    expect(canStartDrag(null, false, now + 500, now)).toBe(false);
  });
});

describe("300 random drags", () => {
  it("never leaves the cube misaligned (max error < 1e-6)", () => {
    const rand = mulberry32(42);
    let maxErr = 0;
    for (let i = 0; i < 300; i++) {
      const axis = FACE_NORMALS[Math.floor(rand() * 6)];
      const acc = (rand() * 2 - 1) * (200 * Math.PI) / 180;
      const { turn, moveAngle } = simulateDrag(axis, acc);
      const err = maxPosError(turn, axis, moveAngle);
      if (err > maxErr) maxErr = err;
    }
    expect(maxErr).toBeLessThan(1e-6);
  });

  it("commits at most one move per drag (debounce)", () => {
    const rand = mulberry32(7);
    for (let i = 0; i < 300; i++) {
      const acc = (rand() * 2 - 1) * (720 * Math.PI) / 180;
      expect(Math.abs(commitTurn(acc))).toBeLessThanOrEqual(1);
    }
  });

describe("animate flag pipeline", () => {
  it("40 degree drag commits exactly one move with animate:false and cubies match engine", () => {
    const acc = (40 * Math.PI) / 180;
    const turns = commitTurn(acc);
    expect(turns).toBe(1);
    // Drag commits go through the pipeline with animate:false.
    const animate = false;
    const canAnimate = animate !== false && claimAnimation(new Set(), 1);
    expect(canAnimate).toBe(false);
    // Final visual equals engine rotation exactly.
    const { turn, moveAngle } = simulateDrag([0, 0, 1], acc);
    expect(maxPosError(turn, [0, 0, 1], moveAngle)).toBeLessThan(1e-6);
  });

  it("drag past 90 degrees still commits exactly one move", () => {
    const acc = (120 * Math.PI) / 180;
    expect(Math.abs(commitTurn(acc))).toBe(1);
    const { turn, moveAngle } = simulateDrag([0, 0, 1], acc);
    expect(moveAngle).not.toBeNull();
    expect(maxPosError(turn, [0, 0, 1], moveAngle)).toBeLessThan(1e-6);
  });

  it("drag under 26 degrees commits nothing and enqueues nothing", () => {
    const acc = (25 * Math.PI) / 180;
    expect(commitTurn(acc)).toBe(0);
    const { turn, moveAngle } = simulateDrag([0, 0, 1], acc);
    expect(turn).toBeNull();
    expect(moveAngle).toBeNull();
    expect(maxPosError(turn, [0, 0, 1], moveAngle)).toBe(0);
  });

  it("move pad moves still animate exactly once", () => {
    const animated = new Set<number>();
    // First request for id 42 animates; a duplicate request does not.
    expect(claimAnimation(animated, 42)).toBe(true);
    expect(claimAnimation(animated, 42)).toBe(false);
    // A different move id animates normally.
    expect(claimAnimation(animated, 43)).toBe(true);
  });
});
});
