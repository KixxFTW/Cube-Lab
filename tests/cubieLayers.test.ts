import { describe, it, expect } from "vitest";
import { FACES } from "../lib/engine/faces";
import { Vec3 } from "../lib/engine/vec";
import { rotateVecRad } from "../lib/engine/faces";
import { cubieCenters, cubieInLayer, applyTurnVec, ActiveTurn, QUARTER } from "../lib/dragMath";

const N = 3;
const CENTERS = cubieCenters(N);
const FACE_NORMALS: Vec3[] = FACES.map((f) => f.normal);

describe("geometric layer membership", () => {
  it("every grid position has a cubie (27 for 3x3, incl. core)", () => {
    expect(CENTERS.length).toBe(27);
    expect(CENTERS).toContainEqual([0, 0, 0]);
    for (const f of FACE_NORMALS) {
      const center: Vec3 = [f[0], f[1], f[2]];
      expect(CENTERS).toContainEqual(center);
    }
  });

  it("face moves turn 9 cubies including the face center", () => {
    for (const f of FACE_NORMALS) {
      for (const layer of [1, -1]) {
        const set = CENTERS.filter((c) => cubieInLayer(c, f, layer, N));
        expect(set.length).toBe(9);
        const faceCenter: Vec3 = [f[0] * layer + 0, f[1] * layer + 0, f[2] * layer + 0];
        expect(set).toContainEqual(faceCenter);
      }
    }
  });

  it("slice moves turn 9 cubies including the core", () => {
    for (const axis of [[1, 0, 0], [0, 1, 0], [0, 0, 1]] as Vec3[]) {
      const set = CENTERS.filter((c) => cubieInLayer(c, axis, 0, N));
      expect(set.length).toBe(9);
      expect(set).toContainEqual([0, 0, 0]);
    }
  });

  it("wide moves turn 18 cubies", () => {
    for (const f of FACE_NORMALS) {
      const set = CENTERS.filter((c) => cubieInLayer(c, f, 1, N) || cubieInLayer(c, f, 0, N));
      expect(set.length).toBe(18);
    }
  });
});

describe("center cubie rotation", () => {
  it("U center rotates 45° about Y during a U turn", () => {
    const axis: Vec3 = [0, 1, 0];
    const turn: ActiveTurn = { axis, coord: 1, angle: Math.PI / 4 };
    const center: Vec3 = [0, 1, 0];
    expect(cubieInLayer(center, axis, 1, N)).toBe(true);
    // Position on the axis is unchanged; orientation rotates with the layer.
    const rotatedNormal = applyTurnVec([1, 0, 0], turn);
    const expected = rotateVecRad([1, 0, 0], axis, Math.PI / 4);
    for (let i = 0; i < 3; i++) expect(rotatedNormal[i]).toBeCloseTo(expected[i], 10);
    const pos = applyTurnVec(center, turn);
    expect(pos[0]).toBeCloseTo(0, 10);
    expect(pos[1]).toBeCloseTo(1, 10);
    expect(pos[2]).toBeCloseTo(0, 10);
  });

  it("every cubie matches engine state after a committed move", () => {
    const axis: Vec3 = [0, 1, 0];
    const turn: ActiveTurn = { axis, coord: 1, angle: QUARTER };
    let maxErr = 0;
    for (const c of CENTERS) {
      const inLayer = cubieInLayer(c, axis, 1, N);
      const visual = inLayer ? applyTurnVec(c, turn) : c;
      const expected = inLayer ? rotateVecRad(c, axis, -3 * QUARTER) : c;
      const d = Math.hypot(visual[0] - expected[0], visual[1] - expected[1], visual[2] - expected[2]);
      if (d > maxErr) maxErr = d;
    }
    expect(maxErr).toBeLessThan(1e-6);
  });
});
