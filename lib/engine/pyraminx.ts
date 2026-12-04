import { Vec3, dot, cross, len, scale, add } from "./vec";

export const PYRA_MOVES = 8;

const VERTS: Vec3[] = [
  [1, 1, 1],
  [1, -1, -1],
  [-1, 1, -1],
  [-1, -1, 1],
];

const FACE_NORMALS: Vec3[] = VERTS.map((v) => scale(v, -1 / len(v)));

const adjCache: number[][] = [];

export function adjFaces(v: number): number[] {
  if (adjCache[v]) return adjCache[v];
  const faces = [0, 1, 2, 3].filter((f) => f !== v);
  const axis = VERTS[v];
  const ref: Vec3 = Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const u = cross(axis, ref);
  const w = cross(axis, u);
  const ul = len(u) || 1;
  const wl = len(w) || 1;
  const un = scale(u, 1 / ul);
  const wn = scale(w, 1 / wl);
  const ordered = [...faces].sort((a, b) => {
    const na = FACE_NORMALS[a];
    const nb = FACE_NORMALS[b];
    const aa = Math.atan2(dot(na, wn), dot(na, un));
    const ab = Math.atan2(dot(nb, wn), dot(nb, un));
    return aa - ab;
  });
  adjCache[v] = ordered;
  return ordered;
}

function rotateAboutAxis(v: Vec3, axis: Vec3, angle: number): Vec3 {
  const k = scale(axis, 1 / len(axis));
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return add(add(scale(v, c), scale(cross(k, v), s)), scale(k, dot(k, v) * (1 - c)));
}

function nearestIndex(v: Vec3, candidates: Vec3[]): number {
  let best = 0;
  let bestD = -Infinity;
  for (let i = 0; i < candidates.length; i++) {
    const d = dot(v, candidates[i]);
    if (d > bestD) { bestD = d; best = i; }
  }
  return best;
}

export interface PyraMoveGeom {
  fixed: number;
  dest: number[];
  coMap: number[][];
}

let geoms: PyraMoveGeom[] | null = null;

export function getPyraMoveGeoms(): PyraMoveGeom[] {
  if (geoms) return geoms;
  geoms = [];
  for (let f = 0; f < 4; f++) {
    for (const dir of [1, -1] as const) {
      const axis = VERTS[f];
      const angle = (dir * 2 * Math.PI) / 3;
      const dest = [0, 1, 2, 3];
      for (let p = 0; p < 4; p++) {
        if (p === f) continue;
        const rv = rotateAboutAxis(VERTS[p], axis, angle);
        dest[p] = nearestIndex(rv, VERTS);
      }
      const coMap: number[][] = Array.from({ length: 4 }, () => [0, 0, 0]);
      for (let p = 0; p < 4; p++) {
        if (p === f) continue;
        const q = dest[p];
        const afP = adjFaces(p);
        const afQ = adjFaces(q);
        for (let o = 0; o < 3; o++) {
          const oldFace = afP[o];
          const rotated = rotateAboutAxis(FACE_NORMALS[oldFace], axis, angle);
          const newFace = nearestIndex(rotated, FACE_NORMALS);
          coMap[p][o] = afQ.indexOf(newFace);
        }
      }
      geoms.push({ fixed: f, dest, coMap });
    }
  }
  return geoms;
}

export interface PyraState {
  cp: number[];
  co: number[];
}

export function solvedPyra(): PyraState {
  return { cp: [0, 1, 2, 3], co: [0, 0, 0, 0] };
}

export function applyPyraMove(s: PyraState, m: number): PyraState {
  const g = getPyraMoveGeoms()[m];
  const ncp = [...s.cp];
  const nco = [...s.co];
  for (let p = 0; p < 4; p++) {
    if (p === g.fixed) continue;
    const q = g.dest[p];
    ncp[q] = s.cp[p];
    nco[q] = g.coMap[p][s.co[p]];
  }
  return { cp: ncp, co: nco };
}

export function pyraMoveLabel(m: number): string {
  return "ULRB"[Math.floor(m / 2)] + (m % 2 === 1 ? "'" : "");
}

export function parsePyraMove(label: string): number | null {
  const face = "ULRB".indexOf(label[0].toUpperCase());
  if (face < 0 || label.length > 2) return null;
  return face * 2 + (label.includes("'") ? 1 : 0);
}

const N_PERM = 24;
const N_ORIENT = 27;
const N_STATE = N_PERM * N_ORIENT;

function permRank(p: number[]): number {
  let rank = 0;
  const used = new Array(4).fill(false);
  for (let i = 0; i < 4; i++) {
    let c = 0;
    for (let j = 0; j < p[i]; j++) if (!used[j]) c++;
    rank = rank * (4 - i) + c;
    used[p[i]] = true;
  }
  return rank;
}

function permUnrank(rank: number): number[] {
  const avail = [0, 1, 2, 3];
  const p = new Array(4);
  let r = rank;
  for (let i = 0; i < 4; i++) {
    const f = 4 - i;
    const idx = r % f;
    r = Math.floor(r / f);
    p[i] = avail.splice(idx, 1)[0];
  }
  return p;
}

function stateIndex(s: PyraState): number {
  let o = 0;
  for (let i = 0; i < 3; i++) o = o * 3 + s.co[i];
  return permRank(s.cp) * N_ORIENT + o;
}

function indexToState(idx: number): PyraState {
  const cp = permUnrank(Math.floor(idx / N_ORIENT));
  let r = idx % N_ORIENT;
  const co = new Array(4).fill(0);
  for (let i = 2; i >= 0; i--) {
    co[i] = r % 3;
    r = Math.floor(r / 3);
  }
  co[3] = (3 - ((co[0] + co[1] + co[2]) % 3)) % 3;
  return { cp, co };
}

let db: Uint8Array | null = null;
let parent: Int32Array | null = null;

export function buildPyraDB(): void {
  if (db) return;
  db = new Uint8Array(N_STATE);
  parent = new Int32Array(N_STATE).fill(-1);
  const q = new Int32Array(N_STATE);
  let qh = 0, qt = 0;
  q[qt++] = 0;
  while (qh < qt) {
    const cur = q[qh++];
    const st = indexToState(cur);
    const d = db[cur];
    for (let m = 0; m < PYRA_MOVES; m++) {
      const ns = applyPyraMove(st, m);
      const ni = stateIndex(ns);
      if (db[ni] === 0 && ni !== 0) {
        db[ni] = d + 1;
        parent![ni] = cur * PYRA_MOVES + m;
        q[qt++] = ni;
      }
    }
  }
}

export function solvePyra(s: PyraState): string[] | null {
  buildPyraDB();
  let cur = stateIndex(s);
  if (cur === 0) return [];
  const moves: string[] = [];
  while (cur !== 0) {
    const p = parent![cur];
    if (p < 0) return null;
    const m = p % PYRA_MOVES;
    moves.push(pyraMoveLabel(m ^ 1));
    cur = Math.floor(p / PYRA_MOVES);
  }
  return moves;
}

export function scramblePyra(len: number, rand: () => number = Math.random): PyraState {
  let s = solvedPyra();
  let lastFace = -1;
  for (let i = 0; i < len; i++) {
    let m = Math.floor(rand() * PYRA_MOVES);
    const face = Math.floor(m / 2);
    if (face === lastFace) m = (m + 2) % PYRA_MOVES;
    lastFace = Math.floor(m / 2);
    s = applyPyraMove(s, m);
  }
  return s;
}

export function pyraIsSolved(s: PyraState): boolean {
  for (let i = 0; i < 4; i++) {
    if (s.cp[i] !== i || s.co[i] !== 0) return false;
  }
  return true;
}

export function pyraFacelets(s: PyraState): number[] {
  const facelets = new Array(12).fill(-1);
  for (let p = 0; p < 4; p++) {
    const piece = s.cp[p];
    const o = s.co[p];
    const afP = adjFaces(p);
    const afPiece = adjFaces(piece);
    for (let k = 0; k < 3; k++) {
      const face = afP[k];
      const localJ = (((k - o) % 3) + 3) % 3;
      const color = afPiece[localJ];
      const positionsOnFace = [0, 1, 2, 3].filter((x) => x !== face);
      const slot = positionsOnFace.indexOf(p);
      facelets[face * 3 + slot] = color;
    }
  }
  return facelets;
}
