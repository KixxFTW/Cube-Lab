import { Vec3, v3, add, scale } from "./vec";

export const FACE_ORDER = ["U", "R", "F", "D", "L", "B"] as const;
export type FaceName = (typeof FACE_ORDER)[number];
export const FACE_INDEX: Record<FaceName, number> = { U: 0, R: 1, F: 2, D: 3, L: 4, B: 5 };

export interface FaceDef {
  name: FaceName;
  normal: Vec3;
  right: Vec3;
  up: Vec3;
  color: string;
}

export const FACES: FaceDef[] = [
  { name: "U", normal: v3(0, 1, 0), right: v3(1, 0, 0), up: v3(0, 0, -1), color: "#f5f5f5" },
  { name: "R", normal: v3(1, 0, 0), right: v3(0, 0, -1), up: v3(0, 1, 0), color: "#c41e3a" },
  { name: "F", normal: v3(0, 0, 1), right: v3(1, 0, 0), up: v3(0, 1, 0), color: "#0a7a3d" },
  { name: "D", normal: v3(0, -1, 0), right: v3(1, 0, 0), up: v3(0, 0, 1), color: "#ffd21f" },
  { name: "L", normal: v3(-1, 0, 0), right: v3(0, 0, 1), up: v3(0, 1, 0), color: "#ff6a00" },
  { name: "B", normal: v3(0, 0, -1), right: v3(-1, 0, 0), up: v3(0, 1, 0), color: "#1c3fd6" },
];

export const AXIS_INDEX: Record<string, number> = { x: 0, y: 1, z: 2 };

export function faceletCount(n: number): number {
  return 6 * n * n;
}

export function stickerPosition(face: number, row: number, col: number, n: number): Vec3 {
  const f = FACES[face];
  const half = n / 2;
  const off = (k: number) => k - (n - 1) / 2;
  const p = add(
    add(scale(f.normal, half), scale(f.right, off(col))),
    scale(f.up, -off(row)),
  );
  return p;
}

export function stickerNormal(face: number): Vec3 {
  return FACES[face].normal;
}

export function faceOfNormal(normal: Vec3): number {
  for (let i = 0; i < 6; i++) {
    const n = FACES[i].normal;
    if (n[0] === normal[0] && n[1] === normal[1] && n[2] === normal[2]) return i;
  }
  return -1;
}

function rot90(v: Vec3, axis: Vec3): Vec3 {
  const [x, y, z] = v;
  if (axis[0] !== 0) {
    const s = axis[0] > 0 ? 1 : -1;
    return [x, s * -z, s * y];
  }
  if (axis[1] !== 0) {
    const s = axis[1] > 0 ? 1 : -1;
    return [s * z, y, s * -x];
  }
  const s = axis[2] > 0 ? 1 : -1;
  return [s * -y, s * x, z];
}

export function rotateVec(v: Vec3, axis: Vec3, quarterTurns: number): Vec3 {
  const turns = ((quarterTurns % 4) + 4) % 4;
  let out = v;
  for (let i = 0; i < turns; i++) out = rot90(out, axis);
  return out;
}

export function rotateVecRad(v: Vec3, axis: Vec3, angle: number): Vec3 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const [kx, ky, kz] = axis;
  const [x, y, z] = v;
  const dot = kx * x + ky * y + kz * z;
  const t = 1 - c;
  return [
    x * c + (ky * z - kz * y) * s + kx * dot * t,
    y * c + (kz * x - kx * z) * s + ky * dot * t,
    z * c + (kx * y - ky * x) * s + kz * dot * t,
  ];
}
