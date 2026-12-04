import { Vec3, norm, scale, len, dot, add, cross } from "./vec";

/**
 * Pyraminx solver: edges + centers solved optimally by BFS over 933,120 states,
 * tips solved afterwards with at most one tip move each.
 *
 * Move permutations are generated from 3D geometry: each face turn is a real
 * 120° rotation about the axis through a vertex, applied to piece positions and
 * face normals. Edge flips fall out of matching rotated sticker normals to the
 * destination slots.
 */

// ---------------------------------------------------------------------------
// Geometry
// ---------------------------------------------------------------------------

const VERTS: Vec3[] = [
  [1, 1, 1],
  [1, -1, -1],
  [-1, 1, -1],
  [-1, -1, 1],
];

// Face normal of the face opposite vertex i (outward).
const FN: Vec3[] = VERTS.map((v) => norm(scale(v, -1 / len(v))));

const EDGE_PAIRS: [number, number][] = [
  [0, 1],
  [0, 2],
  [0, 3],
  [1, 2],
  [1, 3],
  [2, 3],
];

const PAIR_TO_IDX = new Map<string, number>();
EDGE_PAIRS.forEach(([a, b], i) => PAIR_TO_IDX.set(`${a},${b}`, i));

function edgeIndexOf(a: number, b: number): number {
  if (a > b) [a, b] = [b, a];
  const i = PAIR_TO_IDX.get(`${a},${b}`);
  if (i === undefined) throw new Error(`bad edge ${a},${b}`);
  return i;
}

// The two vertices not in {a,b}, sorted ascending.
function compOf(a: number, b: number): [number, number] {
  const c = [0, 1, 2, 3].filter((x) => x !== a && x !== b);
  return [c[0], c[1]];
}

function rot(v: Vec3, k: Vec3, ang: number): Vec3 {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  const kv = cross(k, v);
  const kdv = dot(k, v);
  return add(add(scale(v, c), scale(kv, s)), scale(k, kdv * (1 - c)));
}

const MOVE_LETTERS = ["U", "L", "R", "B"] as const;

export interface PyraMoveGeom {
  vertex: number;
  dir: 1 | -1;
  label: string;
  // For each edge position (source), the destination position index.
  dst: number[];
  // flipDelta[src][oldOrient] = newOrient at destination.
  flipDelta: [number, number][];
}

let moveGeoms: PyraMoveGeom[] | null = null;

function nearestVertex(v: Vec3): number {
  let best = 0;
  let bd = -Infinity;
  for (let i = 0; i < 4; i++) {
    const d = dot(v, VERTS[i]);
    if (d > bd) {
      bd = d;
      best = i;
    }
  }
  return best;
}

export function getPyraMoveGeoms(): PyraMoveGeom[] {
  if (moveGeoms) return moveGeoms;
  moveGeoms = [];
  for (let v = 0; v < 4; v++) {
    for (const dir of [1, -1] as const) {
      const axis = norm(VERTS[v]);
      const ang = (dir * 2 * Math.PI) / 3;
      // Vertex permutation induced by the rotation (v fixed).
      const pi = [0, 1, 2, 3];
      for (let x = 0; x < 4; x++) {
        if (x === v) continue;
        pi[x] = nearestVertex(rot(VERTS[x], axis, ang));
      }
      const dst = new Array<number>(6).fill(-1);
      const flipDelta: [number, number][] = [];
      for (let e = 0; e < 6; e++) {
        const [a, b] = EDGE_PAIRS[e];
        const incident = a === v || b === v;
        if (!incident) {
          dst[e] = e;
          flipDelta.push([0, 1]); // identity
          continue;
        }
        const other = a === v ? b : a;
        const newOther = pi[other];
        const e2 = edgeIndexOf(v, newOther);
        dst[e] = e2;
        // Source slots.
        const [p, q] = compOf(a, b);
        const sA = FN[p];
        const sB = FN[q];
        // Destination slots.
        const [p2, q2] = compOf(v, newOther);
        const dA = FN[p2];
        const dB = FN[q2];
        // For each old orientation, rotate sticker directions and match.
        const fd: [number, number] = [0, 0];
        for (let o = 0; o < 2; o++) {
          // orient 0: stickerX faces sA, stickerY faces sB. orient 1: swapped.
          const rx = rot(o === 0 ? sA : sB, axis, ang);
          if (dot(rx, dA) > 0.9) fd[o] = 0;
          else if (dot(rx, dB) > 0.9) fd[o] = 1;
          else throw new Error(`pyraminx geom: sticker did not land on a slot (move v=${v} dir=${dir} edge=${e} orient=${o})`);
        }
        flipDelta.push(fd);
      }
      moveGeoms.push({
        vertex: v,
        dir,
        label: MOVE_LETTERS[v] + (dir < 0 ? "'" : ""),
        dst,
        flipDelta,
      });
    }
  }
  return moveGeoms;
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

export interface PyraState {
  // perm[pos] = edge piece id (0..5) at position pos.
  perm: number[];
  // flip[pos] = orientation (0/1) of the piece at position pos.
  flip: number[];
  // co[i] = orientation (0..2) of center i.
  co: number[];
  // to[i] = orientation (0..2) of tip i.
  to: number[];
}

export function solvedPyraState(): PyraState {
  return {
    perm: [0, 1, 2, 3, 4, 5],
    flip: [0, 0, 0, 0, 0, 0],
    co: [0, 0, 0, 0],
    to: [0, 0, 0, 0],
  };
}

function moveIndexOf(label: string): number | null {
  const up = label.toUpperCase();
  const v = MOVE_LETTERS.indexOf(up[0] as (typeof MOVE_LETTERS)[number]);
  if (v < 0) return null;
  const prime = up.includes("'");
  return v * 2 + (prime ? 1 : 0);
}

export function pyraMoveLabel(m: number): string {
  return getPyraMoveGeoms()[m].label;
}

export function applyPyraMove(s: PyraState, m: number): PyraState {
  const g = getPyraMoveGeoms()[m];
  const nperm = new Array<number>(6);
  const nflip = new Array<number>(6);
  for (let p = 0; p < 6; p++) {
    const d = g.dst[p];
    nperm[d] = s.perm[p];
    nflip[d] = g.flipDelta[p][s.flip[p]];
  }
  const nco = [...s.co];
  nco[g.vertex] = (((nco[g.vertex] + g.dir) % 3) + 3) % 3;
  const nto = [...s.to];
  nto[g.vertex] = (((nto[g.vertex] + g.dir) % 3) + 3) % 3;
  return { perm: nperm, flip: nflip, co: nco, to: nto };
}

export function applyPyraLabel(s: PyraState, label: string): PyraState {
  const m = moveIndexOf(label);
  if (m === null) throw new Error(`bad pyraminx move ${label}`);
  return applyPyraMove(s, m);
}

// Tip moves (lowercase) spin one tip without touching edges/centers.
export function applyPyraTip(s: PyraState, v: number, dir: 1 | -1): PyraState {
  const nto = [...s.to];
  nto[v] = (((nto[v] + dir) % 3) + 3) % 3;
  return { ...s, to: nto };
}

export function pyraTipLabel(v: number, dir: 1 | -1): string {
  return MOVE_LETTERS[v].toLowerCase() + (dir < 0 ? "'" : "");
}

// Apply a solution label: uppercase = face move, lowercase = tip move.
export function applyPyraAnyLabel(s: PyraState, label: string): PyraState {
  const ch = label[0];
  const v = MOVE_LETTERS.indexOf(ch.toUpperCase() as (typeof MOVE_LETTERS)[number]);
  if (v < 0) throw new Error(`bad pyraminx move ${label}`);
  const dir: 1 | -1 = label.includes("'") ? -1 : 1;
  if (ch === ch.toLowerCase()) return applyPyraTip(s, v, dir);
  return applyPyraMove(s, v * 2 + (dir < 0 ? 1 : 0));
}

export function pyraIsSolved(s: PyraState): boolean {
  for (let i = 0; i < 6; i++) if (s.perm[i] !== i || s.flip[i] !== 0) return false;
  for (let i = 0; i < 4; i++) if (s.co[i] !== 0 || s.to[i] !== 0) return false;
  return true;
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

function permParity(p: number[]): number {
  // sign via inversion count
  let inv = 0;
  for (let i = 0; i < p.length; i++)
    for (let j = i + 1; j < p.length; j++) if (p[i] > p[j]) inv++;
  return inv % 2;
}

export function validatePyraState(s: PyraState): string | null {
  const seen = new Set<number>();
  for (const p of s.perm) {
    if (p < 0 || p > 5 || seen.has(p)) return "The edge pieces are not a valid set.";
    seen.add(p);
  }
  for (const f of s.flip) if (f !== 0 && f !== 1) return "Bad edge orientation.";
  for (const c of s.co) if (c < 0 || c > 2) return "Bad center orientation.";
  for (const t of s.to) if (t < 0 || t > 2) return "Bad tip orientation.";
  if (permParity(s.perm) !== 0) {
    return "The edge pieces are in an impossible state: their order is odd. This cannot happen on a real Pyraminx.";
  }
  const flips = s.flip.reduce((a, b) => a + b, 0);
  if (flips % 2 !== 0) {
    return "The edge pieces are in an impossible state: an odd number of edges are flipped. This cannot happen on a real Pyraminx.";
  }
  return null;
}

// ---------------------------------------------------------------------------
// Encoding for worker transport (facelets: number[])
// ---------------------------------------------------------------------------

export function encodePyraState(s: PyraState): number[] {
  return [...s.perm, ...s.flip, ...s.co, ...s.to];
}

export function decodePyraFacelets(facelets: number[]): PyraState | null {
  if (!Array.isArray(facelets) || facelets.length !== 20) return null;
  const nums = facelets.map((x) => Math.trunc(x));
  const s: PyraState = {
    perm: nums.slice(0, 6),
    flip: nums.slice(6, 12),
    co: nums.slice(12, 16),
    to: nums.slice(16, 20),
  };
  return s;
}

// ---------------------------------------------------------------------------
// Permutation / flip ranking (even only)
// ---------------------------------------------------------------------------

function lehmerRank(p: number[]): number {
  let rank = 0;
  const avail = [0, 1, 2, 3, 4, 5];
  for (let i = 0; i < 6; i++) {
    const idx = avail.indexOf(p[i]);
    rank = rank * (6 - i) + idx;
    avail.splice(idx, 1);
  }
  return rank;
}

function lehmerUnrank(rank: number): number[] {
  const avail = [0, 1, 2, 3, 4, 5];
  const p = new Array<number>(6);
  const weights = [120, 24, 6, 2, 1, 1];
  for (let i = 0; i < 6; i++) {
    const f = 6 - i;
    const idx = Math.floor(rank / weights[i]) % f;
    p[i] = avail.splice(idx, 1)[0];
  }
  return p;
}

// evenPermList[compactIdx] = perm array; permCompactIdx[lehmerRank] = compact idx or -1.
const evenPermList: number[][] = [];
const permCompactIdx = new Int16Array(720).fill(-1);

// flipList[compactIdx] = 6-bit pattern; flipCompactIdx[bits] = compact idx or -1.
const flipList: number[] = [];
const flipCompactIdx = new Int16Array(64).fill(-1);

function popcount(x: number): number {
  let c = 0;
  while (x) {
    c += x & 1;
    x >>= 1;
  }
  return c;
}

function buildRankings(): void {
  if (evenPermList.length) return;
  for (let r = 0; r < 720; r++) {
    const p = lehmerUnrank(r);
    if (permParity(p) === 0) {
      permCompactIdx[r] = evenPermList.length;
      evenPermList.push(p);
    }
  }
  for (let b = 0; b < 64; b++) {
    if (popcount(b) % 2 === 0) {
      flipCompactIdx[b] = flipList.length;
      flipList.push(b);
    }
  }
}

function permToCompact(p: number[]): number {
  buildRankings();
  const idx = permCompactIdx[lehmerRank(p)];
  if (idx < 0) throw new Error("odd permutation cannot be encoded");
  return idx;
}

function compactToPerm(idx: number): number[] {
  buildRankings();
  return evenPermList[idx];
}

function flipToCompact(fl: number[]): number {
  buildRankings();
  let bits = 0;
  for (let i = 0; i < 6; i++) if (fl[i]) bits |= 1 << i;
  const idx = flipCompactIdx[bits];
  if (idx < 0) throw new Error("odd flip count cannot be encoded");
  return idx;
}

function compactToFlip(idx: number): number[] {
  buildRankings();
  const bits = flipList[idx];
  const fl = new Array<number>(6);
  for (let i = 0; i < 6; i++) fl[i] = (bits >> i) & 1;
  return fl;
}

function centerToIdx(co: number[]): number {
  return co[0] * 27 + co[1] * 9 + co[2] * 3 + co[3];
}

function idxToCenter(idx: number): number[] {
  const co = new Array<number>(4);
  co[3] = idx % 3;
  co[2] = Math.floor(idx / 3) % 3;
  co[1] = Math.floor(idx / 9) % 3;
  co[0] = Math.floor(idx / 27) % 3;
  return co;
}

// ---------------------------------------------------------------------------
// Move tables + BFS
// ---------------------------------------------------------------------------

export const PYRA_EDGE_STATES = 360 * 32; // 11,520
export const PYRA_CENTER_STATES = 81;
export const PYRA_STATES = PYRA_EDGE_STATES * PYRA_CENTER_STATES; // 933,120

let moveEdgeTable: Int32Array | null = null;
let moveCenterTable: Int32Array | null = null;
let distTable: Uint8Array | null = null;
let parentTable: Int32Array | null = null;

function buildMoveTables(): void {
  if (moveEdgeTable) return;
  buildRankings();
  const geoms = getPyraMoveGeoms();
  moveEdgeTable = new Int32Array(PYRA_EDGE_STATES * 8);
  for (let ei = 0; ei < PYRA_EDGE_STATES; ei++) {
    const permIdx = Math.floor(ei / 32);
    const flipIdx = ei % 32;
    const perm = compactToPerm(permIdx);
    const flip = compactToFlip(flipIdx);
    for (let m = 0; m < 8; m++) {
      const g = geoms[m];
      const nperm = new Array<number>(6);
      const nflip = new Array<number>(6);
      for (let p = 0; p < 6; p++) {
        const d = g.dst[p];
        nperm[d] = perm[p];
        nflip[d] = g.flipDelta[p][flip[p]];
      }
      const nEdgeIdx = permToCompact(nperm) * 32 + flipToCompact(nflip);
      moveEdgeTable[ei * 8 + m] = nEdgeIdx;
    }
  }
  moveCenterTable = new Int32Array(PYRA_CENTER_STATES * 8);
  for (let ci = 0; ci < PYRA_CENTER_STATES; ci++) {
    const co = idxToCenter(ci);
    for (let m = 0; m < 8; m++) {
      const g = geoms[m];
      const nco = [...co];
      nco[g.vertex] = (((nco[g.vertex] + g.dir) % 3) + 3) % 3;
      moveCenterTable[ci * 8 + m] = centerToIdx(nco);
    }
  }
}

export function buildPyraTables(onProgress?: (frac: number, label: string) => void): void {
  if (distTable) return;
  buildMoveTables();
  distTable = new Uint8Array(PYRA_STATES).fill(255);
  parentTable = new Int32Array(PYRA_STATES).fill(-1);
  const q = new Int32Array(PYRA_STATES);
  let qh = 0;
  let qt = 0;
  q[qt++] = 0;
  distTable[0] = 0;
  const met = moveEdgeTable!;
  const mct = moveCenterTable!;
  let processed = 0;
  while (qh < qt) {
    const cur = q[qh++];
    processed++;
    if (onProgress && processed % 50000 === 0) {
      onProgress(processed / PYRA_STATES, `Building Pyraminx table… ${Math.round((processed / PYRA_STATES) * 100)}%`);
    }
    const edgeIdx = Math.floor(cur / PYRA_CENTER_STATES);
    const centerIdx = cur % PYRA_CENTER_STATES;
    const d = distTable[cur];
    for (let m = 0; m < 8; m++) {
      const ne = met[edgeIdx * 8 + m];
      const nc = mct[centerIdx * 8 + m];
      const ns = ne * PYRA_CENTER_STATES + nc;
      if (distTable[ns] === 255) {
        distTable[ns] = d + 1;
        parentTable![ns] = cur * 8 + m;
        q[qt++] = ns;
      }
    }
  }
  onProgress?.(1, "Pyraminx table ready");
}

export function serializePyraTables(): { dist: ArrayBuffer; parent: ArrayBuffer } {
  buildPyraTables();
  return {
    dist: distTable!.buffer.slice(0) as ArrayBuffer,
    parent: parentTable!.buffer.slice(0) as ArrayBuffer,
  };
}

export function deserializePyraTables(data: { dist: ArrayBuffer; parent: ArrayBuffer }): void {
  buildMoveTables();
  distTable = new Uint8Array(data.dist);
  parentTable = new Int32Array(data.parent);
}

export function pyraTablesReady(): boolean {
  return distTable !== null;
}

// ---------------------------------------------------------------------------
// Solve
// ---------------------------------------------------------------------------

export interface PyraSolveResult {
  moves: string[];
  edgeCenterMoves: number;
}

export function solvePyraState(s: PyraState): PyraSolveResult | { error: string } {
  const err = validatePyraState(s);
  if (err) return { error: err };
  buildPyraTables();
  const edgeIdx = permToCompact(s.perm) * 32 + flipToCompact(s.flip);
  const centerIdx = centerToIdx(s.co);
  const stateIdx = edgeIdx * PYRA_CENTER_STATES + centerIdx;
  if (distTable![stateIdx] === 255) {
    return { error: "This Pyraminx state cannot be reached by legal moves." };
  }
  // Reconstruct edge+center moves. parent[s] = prev*8+m means move m takes
  // prev -> s along the BFS tree (solved -> state). Walking from state back to
  // solved encounters m_n..m_1; the solution applies their inverses in that order.
  const faceMoves: number[] = [];
  let cur = stateIdx;
  while (cur !== 0) {
    const p = parentTable![cur];
    if (p < 0) return { error: "Solver failed to reconstruct a path." };
    const m = p % 8;
    faceMoves.push(m ^ 1); // inverse move (prime <-> non-prime)
    cur = Math.floor(p / 8);
  }
  // Apply face moves to tips, then fix tips.
  const to = [...s.to];
  for (const m of faceMoves) {
    const g = getPyraMoveGeoms()[m];
    to[g.vertex] = (((to[g.vertex] + g.dir) % 3) + 3) % 3;
  }
  const moves: string[] = faceMoves.map((m) => pyraMoveLabel(m));
  for (let v = 0; v < 4; v++) {
    if (to[v] === 1) {
      moves.push(pyraTipLabel(v, -1));
    } else if (to[v] === 2) {
      moves.push(pyraTipLabel(v, 1));
    }
  }
  return { moves, edgeCenterMoves: faceMoves.length };
}

// ---------------------------------------------------------------------------
// Scramble (for tests / UI)
// ---------------------------------------------------------------------------

export function scramblePyraState(len: number, rand: () => number = Math.random): { state: PyraState; moves: string[] } {
  let s = solvedPyraState();
  const moves: string[] = [];
  let lastVertex = -1;
  for (let i = 0; i < len; i++) {
    let m = Math.floor(rand() * 8);
    const v = Math.floor(m / 2);
    if (v === lastVertex) m = (m + 2) % 8;
    lastVertex = Math.floor(m / 2);
    s = applyPyraMove(s, m);
    moves.push(pyraMoveLabel(m));
  }
  return { state: s, moves };
}
