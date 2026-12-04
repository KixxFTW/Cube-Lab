import * as THREE from "three";
import type { Move } from "./engine/cube";
import type { Vec3 } from "./engine/vec";

export const QUARTER = Math.PI / 2;

export function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

/** Fast start, smooth stop, ~1.5deg overshoot settling in the last 15%. */
export function easeTurn(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  if (c <= 0.85) return easeOutCubic(c / 0.85);
  return 1 + 0.017 * Math.sin((Math.PI * (c - 0.85)) / 0.15);
}

/** Signed rotation angle (radians) for a move: -angle quarter turns about move.axis. */
export function moveAngleRad(move: Move): number {
  return -move.angle * QUARTER;
}

export function moveQuaternion(move: Move, progress = 1): THREE.Quaternion {
  const axis = new THREE.Vector3(move.axis[0], move.axis[1], move.axis[2]);
  return new THREE.Quaternion().setFromAxisAngle(axis, moveAngleRad(move) * progress);
}

export function layerCoordOf(pos: THREE.Vector3, axis: Vec3): number {
  const raw = pos.x * axis[0] + pos.y * axis[1] + pos.z * axis[2];
  return Math.round(raw * 1e6) / 1e6;
}

export function cubieOnMoveLayer(pos: THREE.Vector3, move: Move): boolean {
  const c = layerCoordOf(pos, move.axis);
  return move.layers.some((l) => Math.abs(l - c) < 1e-6);
}

/** Snap a position to the cubie grid for size n (coords are i-(n-1)/2). */
export function snapPosition(v: THREE.Vector3, n: number): void {
  const off = (n - 1) / 2;
  v.set(
    Math.round(v.x + off) - off,
    Math.round(v.y + off) - off,
    Math.round(v.z + off) - off,
  );
}

const AXES: THREE.Vector3[] = [
  new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0),
  new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -1, 0),
  new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1),
];

function nearestAxis(v: THREE.Vector3): THREE.Vector3 {
  let best = AXES[0];
  let bestDot = -Infinity;
  for (const a of AXES) {
    const d = Math.abs(v.dot(a));
    if (d > bestDot) { bestDot = d; best = a; }
  }
  return best;
}

/** Snap a quaternion to the nearest multiple of 90 degrees about x/y/z. */
export function snapQuaternion(q: THREE.Quaternion): void {
  const m = new THREE.Matrix4().makeRotationFromQuaternion(q);
  const e = m.elements;
  const c0 = nearestAxis(new THREE.Vector3(e[0], e[1], e[2]));
  const c1 = nearestAxis(new THREE.Vector3(e[4], e[5], e[6]));
  const c2 = new THREE.Vector3().crossVectors(c0, c1);
  if (c2.lengthSq() < 0.5) {
    c2.set(0, 0, 1);
  } else {
    c2.normalize();
    c2.copy(nearestAxis(c2));
  }
  m.makeBasis(c0, c1, c2);
  q.setFromRotationMatrix(m);
}

/** Apply a move's final rotation to a cubie's position+quaternion, then snap. */
export function applyMoveToCubieTransform(
  pos: THREE.Vector3,
  quat: THREE.Quaternion,
  move: Move,
  n: number,
): void {
  const q = moveQuaternion(move, 1);
  pos.applyQuaternion(q);
  quat.premultiply(q);
  snapPosition(pos, n);
  snapQuaternion(quat);
}
