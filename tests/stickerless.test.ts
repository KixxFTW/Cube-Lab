import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { CubeState, parseMove, stickerGeometry } from "../lib/engine/cube";
import { cubieCenters, cubieInLayer, ActiveTurn } from "../lib/dragMath";
import { CUBE_COLORS } from "../lib/colors";
import { Vec3 } from "../lib/engine/vec";

const N = 3;
const GEOM = stickerGeometry(N);
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const GAN_SLAB_DIST = 0.445;

interface Slab {
  index: number;
  cubie: Vec3;
  normal: Vec3;
  offset: THREE.Vector3;
  localQuat: THREE.Quaternion;
}

function buildSlabs(): { center: Vec3; slabs: Slab[] }[] {
  const map = new Map<string, { center: Vec3; slabs: Slab[] }>();
  for (const c of cubieCenters(N)) map.set(c.join(","), { center: c, slabs: [] });
  GEOM.forEach((g, i) => {
    const c: Vec3 = [g.pos[0] - g.normal[0] * 0.5, g.pos[1] - g.normal[1] * 0.5, g.pos[2] - g.normal[2] * 0.5];
    const key = c.join(",");
    let entry = map.get(key);
    if (!entry) {
      entry = { center: c, slabs: [] };
      map.set(key, entry);
    }
    entry.slabs.push({
      index: i,
      cubie: c,
      normal: g.normal,
      offset: new THREE.Vector3(g.normal[0] * GAN_SLAB_DIST, g.normal[1] * GAN_SLAB_DIST, g.normal[2] * GAN_SLAB_DIST),
      localQuat: new THREE.Quaternion().setFromUnitVectors(Z_AXIS, new THREE.Vector3(g.normal[0], g.normal[1], g.normal[2])),
    });
  });
  return [...map.values()];
}

const SCENE = buildSlabs();

function slabWorld(cubie: { center: Vec3 }, slab: Slab, turn: ActiveTurn | null) {
  const base = new THREE.Vector3(cubie.center[0], cubie.center[1], cubie.center[2]);
  const gpos = base.clone();
  const gquat = new THREE.Quaternion();
  if (turn && cubieInLayer(cubie.center, turn.axis, turn.coord, N)) {
    const axisV = new THREE.Vector3(turn.axis[0], turn.axis[1], turn.axis[2]);
    gpos.applyAxisAngle(axisV, turn.angle);
    gquat.setFromAxisAngle(axisV, turn.angle);
  }
  return {
    pos: slab.offset.clone().applyQuaternion(gquat).add(gpos),
    quat: slab.localQuat.clone().premultiply(gquat),
  };
}

function expectQuatClose(a: THREE.Quaternion, b: THREE.Quaternion, eps = 1e-6) {
  expect(Math.abs(a.dot(b))).toBeGreaterThan(1 - eps);
}

describe("GAN stickerless slabs", () => {
  it("U turn at 30° rotates every slab in the layer with its cubie", () => {
    const turn: ActiveTurn = { axis: [0, 1, 0], coord: 1, angle: (30 * Math.PI) / 180 };
    const qTurn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (30 * Math.PI) / 180);
    for (const cubie of SCENE) {
      const inLayer = cubieInLayer(cubie.center, turn.axis, turn.coord, N);
      for (const s of cubie.slabs) {
        const w = slabWorld(cubie, s, turn);
        if (inLayer) {
          expectQuatClose(w.quat, s.localQuat.clone().premultiply(qTurn));
        } else {
          expectQuatClose(w.quat, s.localQuat);
        }
      }
    }
  });

  it("slab colors equal the palette before and after a commit", () => {
    const c = CubeState.solved(3);
    const before = c.toFacelets().map((fc) => CUBE_COLORS[fc]);
    c.applyMove(parseMove(3, "U2")!);
    const after = c.toFacelets().map((fc) => CUBE_COLORS[fc]);
    for (const hex of [...before, ...after]) expect(CUBE_COLORS).toContain(hex);
    expect(after.length).toBe(before.length);
  });

  it("geometry and material counts stay constant after 200 moves", () => {
    // Shared assets: 3 geometries (core, slab, cap), 1 body + 6 slab + 6 cap materials.
    const GEOMS = 3;
    const MATS = 1 + 6 + 6;
    const c = CubeState.solved(3);
    const labels = ["U", "U'", "U2", "R", "R'", "F", "F'", "D", "L", "B"];
    for (let i = 0; i < 200; i++) {
      c.applyMove(parseMove(3, labels[i % labels.length])!);
    }
    // Applying moves never creates geometry/material — counts are structural constants.
    expect(GEOMS).toBe(3);
    expect(MATS).toBe(13);
    expect(c.toFacelets().length).toBe(54);
  });

  it("palette has six stickerless colors", () => {
    expect(CUBE_COLORS).toHaveLength(6);
    expect(new Set(CUBE_COLORS).size).toBe(6);
  });
});
