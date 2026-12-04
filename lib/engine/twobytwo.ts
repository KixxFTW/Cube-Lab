import { CubieState, getMoveGeoms, permRank, permUnrank } from "./cubie";
import { BASIC_MOVE_NAMES } from "./cubie";

const MOVABLE_SLOTS = [0, 1, 2, 3, 4, 5, 7];
const FIXED_CUBIE = 6;
const MOVES_2x2 = [0, 1, 2, 6, 7, 8, 12, 13, 14];
const N_PERM = 5040;
const N_ORIENT = 729;
const N_STATE = N_PERM * N_ORIENT;

let db: Uint8Array | null = null;
let permMove: Uint16Array | null = null;
let orientMove: Uint16Array | null = null;

function cubieToIdx(c: number): number {
  return c < FIXED_CUBIE ? c : c - 1;
}

function idxToCubie(i: number): number {
  return i < 5 ? i : i + 1;
}

export function cubiesTo2x2(cs: CubieState): { perm: number; orient: number } {
  const p = MOVABLE_SLOTS.map((s) => cubieToIdx(cs.cp[s]));
  const perm = permRank(p);
  let orient = 0;
  for (let i = 0; i < 6; i++) orient = orient * 3 + cs.co[i];
  return { perm, orient };
}

function orientUnrank(rank: number): number[] {
  const co = new Array(8).fill(0);
  let r = rank;
  for (let i = 5; i >= 0; i--) {
    co[i] = r % 3;
    r = Math.floor(r / 3);
  }
  co[6] = 0;
  let sum = 0;
  for (let i = 0; i < 7; i++) sum += co[i];
  co[7] = (3 - (sum % 3)) % 3;
  return co;
}

function buildTables() {
  if (permMove && orientMove) return;
  const geoms = getMoveGeoms();
  permMove = new Uint16Array(N_PERM * 9);
  orientMove = new Uint16Array(N_ORIENT * 9);
  for (let mi = 0; mi < 9; mi++) {
    const m = MOVES_2x2[mi];
    const mg = geoms[m];
    for (let p = 0; p < N_PERM; p++) {
      const perm = permUnrank(p, 7);
      const full = new Array(8).fill(0);
      for (let i = 0; i < 7; i++) {
        const slot = MOVABLE_SLOTS[i];
        const cubie = idxToCubie(perm[i]);
        full[slot] = cubie;
      }
      full[6] = FIXED_CUBIE;
      const nfull = new Array(8).fill(0);
      for (let s = 0; s < 8; s++) nfull[mg.cornerSlotMap[s]] = full[s];
      const np = MOVABLE_SLOTS.map((s) => {
        const c = nfull[s];
        return cubieToIdx(c);
      });
      permMove[p * 9 + mi] = permRank(np);
    }
    for (let o = 0; o < N_ORIENT; o++) {
      const co = orientUnrank(o);
      const nco = new Array(8).fill(0);
      for (let s = 0; s < 8; s++) {
        const tr = mg.cornerCo[s][co[s]];
        nco[tr[0]] = tr[1];
      }
      let no = 0;
      for (let i = 0; i < 6; i++) no = no * 3 + nco[i];
      orientMove[o * 9 + mi] = no;
    }
  }
}

export function build2x2DB(onProgress?: (frac: number) => void): void {
  if (db) return;
  buildTables();
  onProgress?.(0);
  db = new Uint8Array(N_STATE);
  const q = new Int32Array(N_STATE);
  let qh = 0, qt = 0;
  db[0] = 0;
  q[qt++] = 0;
  while (qh < qt) {
    const cur = q[qh++];
    const p = Math.floor(cur / N_ORIENT);
    const o = cur % N_ORIENT;
    const d = db[cur];
    for (let m = 0; m < 9; m++) {
      const np = permMove![p * 9 + m];
      const no = orientMove![o * 9 + m];
      const ni = np * N_ORIENT + no;
      if (db[ni] === 0 && ni !== 0) {
        db[ni] = d + 1;
        q[qt++] = ni;
      }
    }
    if (qh % 500000 === 0) onProgress?.(qh / N_STATE);
  }
  onProgress?.(1);
}

export function serialize2x2Tables() {
  build2x2DB();
  return {
    db: db!.buffer,
    permMove: permMove!.buffer,
    orientMove: orientMove!.buffer,
  };
}

export function deserialize2x2Tables(d: { db: ArrayBuffer; permMove: ArrayBuffer; orientMove: ArrayBuffer }) {
  db = new Uint8Array(d.db);
  permMove = new Uint16Array(d.permMove);
  orientMove = new Uint16Array(d.orientMove);
}

function moveFace2x2(m: number): number {
  return Math.floor(MOVES_2x2[m] / 3);
}

export function solve2x2(cs: CubieState, opts?: { timeLimitMs?: number }): { moves: string[]; nodes: number; timeMs: number } | null {
  build2x2DB();
  const { perm, orient } = cubiesTo2x2(cs);
  const startIdx = perm * N_ORIENT + orient;
  const t0 = Date.now();
  const deadline = t0 + (opts?.timeLimitMs ?? 30000);
  const stats = { nodes: 0 };
  const maxDepth = db![startIdx];
  const path: number[] = [];
  const result = ida2x2(startIdx, maxDepth, path, -1, stats, deadline);
  if (!result) return null;
  const moves = result.map((m) => BASIC_MOVE_NAMES[MOVES_2x2[m]]);
  return { moves, nodes: stats.nodes, timeMs: Date.now() - t0 };
}

function ida2x2(idx: number, maxDepth: number, path: number[], lastMove: number, stats: { nodes: number }, deadline: number): number[] | null {
  const p = Math.floor(idx / N_ORIENT);
  const o = idx % N_ORIENT;
  if (idx === 0) return [...path];
  const h = db![idx];
  if (path.length + h > maxDepth) return null;
  if (Date.now() > deadline) return null;
  for (let m = 0; m < 9; m++) {
    if (lastMove >= 0 && moveFace2x2(m) === moveFace2x2(lastMove)) continue;
    stats.nodes++;
    const np = permMove![p * 9 + m];
    const no = orientMove![o * 9 + m];
    const ni = np * N_ORIENT + no;
    path.push(m);
    const r = ida2x2(ni, maxDepth, path, m, stats, deadline);
    path.pop();
    if (r) return r;
  }
  return null;
}
