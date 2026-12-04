import { Vec3, v3, eq, key } from "./vec";
import { rotateVec } from "./faces";
import { faceletIndexFromNormalPos } from "./cube";

export const CORNER_SLOTS: Vec3[] = [
  v3(1, 1, 1), v3(-1, 1, 1), v3(-1, 1, -1), v3(1, 1, -1),
  v3(1, -1, 1), v3(-1, -1, 1), v3(-1, -1, -1), v3(1, -1, -1),
];

export const EDGE_SLOTS: Vec3[] = [
  v3(1, 1, 0), v3(0, 1, 1), v3(-1, 1, 0), v3(0, 1, -1),
  v3(1, -1, 0), v3(0, -1, 1), v3(-1, -1, 0), v3(0, -1, -1),
  v3(1, 0, 1), v3(-1, 0, 1), v3(-1, 0, -1), v3(1, 0, -1),
];

export const SLICE_EDGE_SLOTS = [8, 9, 10, 11];
export const UD_EDGE_SLOTS = [0, 1, 2, 3, 4, 5, 6, 7];

const AXES: Vec3[] = [v3(1, 0, 0), v3(-1, 0, 0), v3(0, 1, 0), v3(0, -1, 0), v3(0, 0, 1), v3(0, 0, -1)];

export interface SlotSticker {
  normal: Vec3;
  facelet: number;
}

export interface CornerSlotInfo {
  pos: Vec3;
  stickers: SlotSticker[];
  triple: Vec3[];
  yIndex: number;
}

export interface EdgeSlotInfo {
  pos: Vec3;
  stickers: SlotSticker[];
  primaryDir: Vec3;
  isSlice: boolean;
}

function slotNormals(pos: Vec3): Vec3[] {
  const out: Vec3[] = [];
  for (let a = 0; a < 3; a++) {
    const c = pos[a];
    if (c !== 0) {
      const n = v3(0, 0, 0);
      n[a] = Math.sign(c);
      out.push(n);
    }
  }
  return out;
}

function cornerTriple(pos: Vec3): Vec3[] {
  const yN = v3(0, Math.sign(pos[1]), 0);
  const xN = v3(Math.sign(pos[0]), 0, 0);
  const zN = v3(0, 0, Math.sign(pos[2]));
  const d: Vec3 = [Math.sign(pos[0]), Math.sign(pos[1]), Math.sign(pos[2])];
  const crossXZ: Vec3 = [
    xN[1] * zN[2] - xN[2] * zN[1],
    xN[2] * zN[0] - xN[0] * zN[2],
    xN[0] * zN[1] - xN[1] * zN[0],
  ];
  const dotd = crossXZ[0] * d[0] + crossXZ[1] * d[1] + crossXZ[2] * d[2];
  return dotd > 0 ? [yN, xN, zN] : [yN, zN, xN];
}

let cornerInfos: Map<number, CornerSlotInfo[]> = new Map();
let edgeInfos: Map<number, EdgeSlotInfo[]> = new Map();

export function getCornerInfos(n = 3): CornerSlotInfo[] {
  const cached = cornerInfos.get(n);
  if (cached) return cached;
  const scale = (n - 1) / 2;
  const infos = CORNER_SLOTS.map((unit) => {
    const pos = v3(unit[0] * scale, unit[1] * scale, unit[2] * scale);
    const normals = slotNormals(unit);
    const stickers = normals.map((normal) => ({
      normal,
      facelet: faceletIndexFromNormalPos(n, normal, [pos[0] + normal[0] * 0.5, pos[1] + normal[1] * 0.5, pos[2] + normal[2] * 0.5]),
    }));
    const triple = cornerTriple(unit);
    return { pos, stickers, triple, yIndex: 0 };
  });
  cornerInfos.set(n, infos);
  return infos;
}

export function getEdgeInfos(n = 3): EdgeSlotInfo[] {
  const cached = edgeInfos.get(n);
  if (cached) return cached;
  const scale = (n - 1) / 2;
  const infos = EDGE_SLOTS.map((unit, i) => {
    const pos = v3(unit[0] * scale, unit[1] * scale, unit[2] * scale);
    const normals = slotNormals(unit);
    const isSlice = i >= 8;
    const primaryDir = isSlice ? v3(0, 0, Math.sign(unit[2])) : v3(0, Math.sign(unit[1]), 0);
    const stickers = normals.map((normal) => ({
      normal,
      facelet: faceletIndexFromNormalPos(n, normal, [pos[0] + normal[0] * 0.5, pos[1] + normal[1] * 0.5, pos[2] + normal[2] * 0.5]),
    }));
    return { pos, stickers, primaryDir, isSlice };
  });
  edgeInfos.set(n, infos);
  return infos;
}

export interface CubieState {
  cp: number[];
  co: number[];
  ep: number[];
  eo: number[];
}

export function faceletsToCubies(facelets: ArrayLike<number>, n = 3): CubieState | null {
  const corners = getCornerInfos(n);
  const edges = getEdgeInfos(n);
  const cp = new Array(8).fill(-1);
  const co = new Array(8).fill(0);
  const ep = new Array(12).fill(-1);
  const eo = new Array(12).fill(0);

  const cornerColorSets: number[][] = CORNER_SLOTS.map((pos) =>
    slotNormals(pos).map((nrm) => faceIndexOfNormal(nrm)),
  );
  const edgeColorSets: number[][] = EDGE_SLOTS.map((pos) =>
    slotNormals(pos).map((nrm) => faceIndexOfNormal(nrm)),
  );

  for (let s = 0; s < 8; s++) {
    const colors = corners[s].stickers.map((st) => facelets[st.facelet]);
    const setKey = [...colors].sort((a, b) => a - b).join(",");
    let cubie = -1;
    for (let j = 0; j < 8; j++) {
      const ck = [...cornerColorSets[j]].sort((a, b) => a - b).join(",");
      if (ck === setKey) { cubie = j; break; }
    }
    if (cubie < 0) return null;
    cp[s] = cubie;
    const solvedNormals = slotNormals(CORNER_SLOTS[cubie]);
    const ySolved = solvedNormals.find((nrm) => nrm[1] !== 0)!;
    const yColor = faceIndexOfNormal(ySolved);
    const stickerIdx = colors.indexOf(yColor);
    if (stickerIdx < 0) return null;
    const curNormal = corners[s].stickers[stickerIdx].normal;
    co[s] = corners[s].triple.findIndex((t) => eq(t, curNormal));
    if (co[s] < 0) return null;
  }

  if (n === 2) {
    for (let i = 0; i < 12; i++) { ep[i] = i; eo[i] = 0; }
    return { cp, co, ep, eo };
  }

  for (let s = 0; s < 12; s++) {
    const colors = edges[s].stickers.map((st) => facelets[st.facelet]);
    const setKey = [...colors].sort((a, b) => a - b).join(",");
    let cubie = -1;
    for (let j = 0; j < 12; j++) {
      const ek = [...edgeColorSets[j]].sort((a, b) => a - b).join(",");
      if (ek === setKey) { cubie = j; break; }
    }
    if (cubie < 0) return null;
    ep[s] = cubie;
    const solvedNormals = slotNormals(EDGE_SLOTS[cubie]);
    const isSliceCubie = cubie >= 8;
    const refSolved = solvedNormals.find((nrm) =>
      isSliceCubie ? nrm[2] !== 0 : nrm[1] !== 0,
    )!;
    const refColor = faceIndexOfNormal(refSolved);
    const stickerIdx = colors.indexOf(refColor);
    if (stickerIdx < 0) return null;
    const curNormal = edges[s].stickers[stickerIdx].normal;
    eo[s] = eq(curNormal, edges[s].primaryDir) ? 0 : 1;
  }

  return { cp, co, ep, eo };
}

function faceIndexOfNormal(n: Vec3): number {
  if (n[1] === 1) return 0;
  if (n[0] === 1) return 1;
  if (n[2] === 1) return 2;
  if (n[1] === -1) return 3;
  if (n[0] === -1) return 4;
  return 5;
}

export interface MoveGeom {
  axis: Vec3;
  angle: number;
  cornerSlotMap: number[];
  edgeSlotMap: number[];
  cornerCo: number[][][];
  edgeEo: number[][][];
}

const BASIC_FACES: Array<Vec3> = [
  v3(0, 1, 0), v3(0, -1, 0), v3(1, 0, 0),
  v3(-1, 0, 0), v3(0, 0, 1), v3(0, 0, -1),
];

let moveGeoms: MoveGeom[] | null = null;

export function getMoveGeoms(): MoveGeom[] {
  if (moveGeoms) return moveGeoms;
  const corners = getCornerInfos();
  const edges = getEdgeInfos();
  const out: MoveGeom[] = [];
  for (const axis of BASIC_FACES) {
    for (const angle of [1, 2, 3]) {
      const cornerSlotMap = new Array(8).fill(0);
      const edgeSlotMap = new Array(12).fill(0);
      const cornerCo: number[][][] = [];
      const edgeEo: number[][][] = [];
      for (let s = 0; s < 8; s++) {
        cornerCo.push([[], [], []]);
        const coord = corners[s].pos[0] * axis[0] + corners[s].pos[1] * axis[1] + corners[s].pos[2] * axis[2];
        if (coord === 1) {
          const np = rotateVec(corners[s].pos, axis, -angle);
          const si = CORNER_SLOTS.findIndex((p) => eq(p, np));
          cornerSlotMap[s] = si;
          for (let c = 0; c < 3; c++) {
            const nrm = rotateVec(corners[s].triple[c], axis, -angle);
            const ti = getCornerInfos()[si].triple.findIndex((t) => eq(t, nrm));
            cornerCo[s][c] = [si, ti];
          }
        } else {
          cornerSlotMap[s] = s;
          for (let c = 0; c < 3; c++) cornerCo[s][c] = [s, c];
        }
      }
      for (let s = 0; s < 12; s++) {
        edgeEo.push([[], []]);
        const coord = edges[s].pos[0] * axis[0] + edges[s].pos[1] * axis[1] + edges[s].pos[2] * axis[2];
        if (coord === 1) {
          const np = rotateVec(edges[s].pos, axis, -angle);
          const si = EDGE_SLOTS.findIndex((p) => eq(p, np));
          edgeSlotMap[s] = si;
          for (let e = 0; e < 2; e++) {
            const cur = e === 0 ? edges[s].primaryDir : edges[s].stickers.find((st) => !eq(st.normal, edges[s].primaryDir))!.normal;
            const nrm = rotateVec(cur, axis, -angle);
            const ni = getEdgeInfos()[si];
            const isPrimary = eq(nrm, ni.primaryDir);
            edgeEo[s][e] = [si, isPrimary ? 0 : 1];
          }
        } else {
          edgeSlotMap[s] = s;
          for (let e = 0; e < 2; e++) edgeEo[s][e] = [s, e];
        }
      }
      out.push({ axis, angle, cornerSlotMap, edgeSlotMap, cornerCo, edgeEo });
    }
  }
  moveGeoms = out;
  return out;
}

export function applyMoveToCubies(cs: CubieState, mg: MoveGeom): CubieState {
  const ncp = new Array(8).fill(0);
  const nco = new Array(8).fill(0);
  const nep = new Array(12).fill(0);
  const neo = new Array(12).fill(0);
  for (let s = 0; s < 8; s++) {
    const t = mg.cornerCo[s][cs.co[s]];
    ncp[t[0]] = cs.cp[s];
    nco[t[0]] = t[1];
  }
  for (let s = 0; s < 12; s++) {
    const t = mg.edgeEo[s][cs.eo[s]];
    nep[t[0]] = cs.ep[s];
    neo[t[0]] = t[1];
  }
  return { cp: ncp, co: nco, ep: nep, eo: neo };
}

export function cubiesToCoords(cs: CubieState): { twist: number; flip: number; slice: number; cp: number; ud: number; sp: number } {
  let twist = 0;
  for (let i = 0; i < 7; i++) twist = twist * 3 + cs.co[i];
  let flip = 0;
  for (let i = 0; i < 11; i++) flip = flip * 2 + cs.eo[i];
  const sliceSet = new Set<number>();
  for (let s = 0; s < 12; s++) {
    if (cs.ep[s] >= 8) sliceSet.add(s);
  }
  const slice = combinationRank([...sliceSet].sort((a, b) => a - b), 12, 4);
  const cp = permRank(cs.cp);
  const udArr = UD_EDGE_SLOTS.map((s) => cs.ep[s]);
  const ud = permRank(udArr.map((c) => UD_EDGE_SLOTS.indexOf(c)));
  const spArr = SLICE_EDGE_SLOTS.map((s) => cs.ep[s] - 8);
  const sp = permRank4(spArr);
  return { twist, flip, slice, cp, ud, sp };
}

export function combinationRank(comb: number[], n: number, k: number): number {
  void n;
  let rank = 0;
  for (let i = 0; i < comb.length; i++) rank += binom(comb[i], i + 1);
  return rank;
}

const binomCache = new Map<string, number>();
export function binom(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  const key = `${n},${k}`;
  const c = binomCache.get(key);
  if (c !== undefined) return c;
  let r = 1;
  for (let i = 0; i < k; i++) r = (r * (n - i)) / (i + 1);
  binomCache.set(key, r);
  return r;
}

export function combinationUnrank(rank: number, n: number, k: number): number[] {
  const out = new Array(k);
  let r = rank;
  for (let i = k - 1; i >= 0; i--) {
    let lo = i;
    let hi = n - 1;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (binom(mid, i + 1) <= r) lo = mid; else hi = mid - 1;
    }
    out[i] = lo;
    r -= binom(lo, i + 1);
  }
  return out;
}

export function permRank(p: number[]): number {
  const n = p.length;
  const used = new Array(n).fill(false);
  let rank = 0;
  for (let i = 0; i < n; i++) {
    let c = 0;
    for (let j = 0; j < p[i]; j++) if (!used[j]) c++;
    rank = rank * (n - i) + c;
    used[p[i]] = true;
  }
  return rank;
}

export function permUnrank(rank: number, n: number): number[] {
  const out = new Array(n);
  const avail: number[] = [];
  for (let i = 0; i < n; i++) avail.push(i);
  let r = rank;
  for (let i = n; i >= 1; i--) {
    const f = factorial(i - 1);
    const idx = Math.floor(r / f);
    r = r % f;
    out[n - i] = avail[idx];
    avail.splice(idx, 1);
  }
  return out;
}

function factorial(n: number): number {
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

export function permRank4(p: number[]): number {
  return permRank(p);
}

export function twistUnrank(rank: number): number[] {
  const co = new Array(8).fill(0);
  let r = rank;
  for (let i = 6; i >= 0; i--) {
    co[i] = r % 3;
    r = Math.floor(r / 3);
  }
  let sum = 0;
  for (let i = 0; i < 7; i++) sum += co[i];
  co[7] = ((3 - (sum % 3)) % 3);
  return co;
}

export function flipUnrank(rank: number): number[] {
  const eo = new Array(12).fill(0);
  let r = rank;
  for (let i = 10; i >= 0; i--) {
    eo[i] = r % 2;
    r = Math.floor(r / 2);
  }
  let sum = 0;
  for (let i = 0; i < 11; i++) sum += eo[i];
  eo[11] = sum % 2;
  return eo;
}

export const BASIC_MOVE_NAMES = ["U", "U2", "U'", "D", "D2", "D'", "R", "R2", "R'", "L", "L2", "L'", "F", "F2", "F'", "B", "B2", "B'"];

export function basicMoveIndex(name: string): number {
  return BASIC_MOVE_NAMES.indexOf(name);
}
