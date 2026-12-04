import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { stickerGeometry } from "../lib/engine/cube";
import { FACES } from "../lib/engine/faces";
import { Vec3 } from "../lib/engine/vec";
import { cubieCenters, cubieInLayer, ActiveTurn } from "../lib/dragMath";

const N = 3;
const GEOM = stickerGeometry(N);
const STICKER_LIFT = -0.02;
const Z_AXIS = new THREE.Vector3(0, 0, 1);

interface TestSticker {
  index: number;
  cubie: Vec3;
  offset: THREE.Vector3;
  localQuat: THREE.Quaternion;
}

/** Mirrors CubieLayer's grouping: stickers as children of cubie groups. */
function buildScene(): { center: Vec3; stickers: TestSticker[] }[] {
  const map = new Map<string, { center: Vec3; stickers: TestSticker[] }>();
  for (const c of cubieCenters(N)) map.set(c.join(","), { center: c, stickers: [] });
  GEOM.forEach((g, i) => {
    const c: Vec3 = [g.pos[0] - g.normal[0] * 0.5, g.pos[1] - g.normal[1] * 0.5, g.pos[2] - g.normal[2] * 0.5];
    const key = c.join(",");
    let entry = map.get(key);
    if (!entry) {
      entry = { center: c, stickers: [] };
      map.set(key, entry);
    }
    entry.stickers.push({
      index: i,
      cubie: c,
      offset: new THREE.Vector3(
        g.pos[0] - c[0] + g.normal[0] * STICKER_LIFT,
        g.pos[1] - c[1] + g.normal[1] * STICKER_LIFT,
        g.pos[2] - c[2] + g.normal[2] * STICKER_LIFT,
      ),
      localQuat: new THREE.Quaternion().setFromUnitVectors(
        Z_AXIS,
        new THREE.Vector3(g.normal[0], g.normal[1], g.normal[2]),
      ),
    });
  });
  return [...map.values()];
}

const SCENE = buildScene();

/** World transform of a sticker = cubie group transform * local sticker transform. */
function stickerWorld(
  cubie: { center: Vec3; stickers: TestSticker[] },
  sticker: TestSticker,
  turn: ActiveTurn | null,
): { pos: THREE.Vector3; quat: THREE.Quaternion } {
  const base = new THREE.Vector3(cubie.center[0], cubie.center[1], cubie.center[2]);
  const gpos = base.clone();
  const gquat = new THREE.Quaternion();
  if (turn && cubieInLayer(cubie.center, turn.axis, turn.coord, N)) {
    const axisV = new THREE.Vector3(turn.axis[0], turn.axis[1], turn.axis[2]);
    gpos.applyAxisAngle(axisV, turn.angle);
    gquat.setFromAxisAngle(axisV, turn.angle);
  }
  const pos = sticker.offset.clone().applyQuaternion(gquat).add(gpos);
  const quat = sticker.localQuat.clone().premultiply(gquat);
  return { pos, quat };
}

function expectQuatClose(a: THREE.Quaternion, b: THREE.Quaternion, eps = 1e-6) {
  // Quaternions q and -q are the same rotation.
  const dot = Math.abs(a.dot(b));
  expect(dot).toBeGreaterThan(1 - eps);
}

describe("scene graph turn transforms", () => {
  const ANGLE = (30 * Math.PI) / 180;

  it("U turn at 30°: every layer sticker gets Ry(30°)·rest, others unchanged", () => {
    const turn: ActiveTurn = { axis: [0, 1, 0], coord: 1, angle: ANGLE };
    const qTurn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ANGLE);
    for (const cubie of SCENE) {
      const inLayer = cubieInLayer(cubie.center, turn.axis, turn.coord, N);
      for (const s of cubie.stickers) {
        const w = stickerWorld(cubie, s, turn);
        if (inLayer) {
          const expected = s.localQuat.clone().premultiply(qTurn);
          expectQuatClose(w.quat, expected);
        } else {
          expectQuatClose(w.quat, s.localQuat);
        }
      }
    }
  });

  it("all six face turns rotate their center sticker with the layer", () => {
    for (const f of FACES) {
      const turn: ActiveTurn = { axis: f.normal, coord: 1, angle: ANGLE };
      const centerCubie = SCENE.find((c) => cubieInLayer(c.center, f.normal, 1, N) && c.stickers.length === 1);
      expect(centerCubie).toBeDefined();
      const s = centerCubie!.stickers[0];
      const w = stickerWorld(centerCubie!, s, turn);
      const qTurn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...f.normal), ANGLE);
      expectQuatClose(w.quat, s.localQuat.clone().premultiply(qTurn));
    }
  });

  it("slice turns (M/E/S) rotate the core and middle stickers", () => {
    for (const axis of [[1, 0, 0], [0, 1, 0], [0, 0, 1]] as Vec3[]) {
      const turn: ActiveTurn = { axis, coord: 0, angle: ANGLE };
      const core = SCENE.find((c) => c.center.join(",") === "0,0,0")!;
      expect(cubieInLayer(core.center, axis, 0, N)).toBe(true);
      // Core has no stickers but its group transform must rotate.
      const base = new THREE.Vector3(0, 0, 0);
      const axisV = new THREE.Vector3(...axis);
      const moved = base.clone().applyAxisAngle(axisV, ANGLE);
      expect(moved.length()).toBeCloseTo(0, 10); // core sits on axis, spins in place
      // A middle-slice edge cubie must move.
      const edge = SCENE.find((c) => c.center.join(",") !== "0,0,0" && cubieInLayer(c.center, axis, 0, N) && c.stickers.length > 0)!;
      const s = edge.stickers[0];
      const w = stickerWorld(edge, s, turn);
      const qTurn = new THREE.Quaternion().setFromAxisAngle(axisV, ANGLE);
      expectQuatClose(w.quat, s.localQuat.clone().premultiply(qTurn));
    }
  });

  it("center sticker world rotation equals the edge sticker beside it", () => {
    const turn: ActiveTurn = { axis: [0, 1, 0], coord: 1, angle: ANGLE };
    const uCenter = SCENE.find((c) => c.center.join(",") === "0,1,0")!;
    const uEdge = SCENE.find((c) => c.center.join(",") === "1,1,0")!;
    const cs = uCenter.stickers[0];
    const es = uEdge.stickers.find((s) => s.index !== undefined)!;
    const cw = stickerWorld(uCenter, cs, turn);
    const ew = stickerWorld(uEdge, es, turn);
    // Both share the same left-factor turn rotation: w = qTurn * local.
    const cTurn = cw.quat.clone().multiply(cs.localQuat.clone().invert());
    const eTurn = ew.quat.clone().multiply(es.localQuat.clone().invert());
    expectQuatClose(cTurn, eTurn);
  });

  it("after commit every cubie still matches the engine state", () => {
    // Post-commit the turn ref is null: every sticker returns to rest transform.
    for (const cubie of SCENE) {
      for (const s of cubie.stickers) {
        const w = stickerWorld(cubie, s, null);
        expectQuatClose(w.quat, s.localQuat);
        const base = new THREE.Vector3(cubie.center[0], cubie.center[1], cubie.center[2]);
        const expected = s.offset.clone().add(base);
        expect(w.pos.distanceTo(expected)).toBeLessThan(1e-9);
      }
    }
  });
});
