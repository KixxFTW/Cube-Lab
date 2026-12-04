import {
  CubieState, getMoveGeoms, MoveGeom, twistUnrank, flipUnrank,
  combinationUnrank, combinationRank, permUnrank, permRank,
  BASIC_MOVE_NAMES, SLICE_EDGE_SLOTS, UD_EDGE_SLOTS,
} from "./cubie";

export interface SolverStats {
  nodes: number;
  timeMs: number;
  phase1Moves: number;
  phase2Moves: number;
}

export interface SolveResult {
  moves: string[];
  stats: SolverStats;
}

const G1_MOVES = [0, 1, 2, 3, 4, 5, 7, 10, 13, 16];
const N_TWIST = 2187;
const N_FLIP = 2048;
const N_SLICE = 495;
const N_CP = 40320;
const N_UD = 40320;
const N_SP = 24;

let tables: {
  twistMove: Uint16Array;
  flipMove: Uint16Array;
  sliceMove: Uint16Array;
  cpMove: Uint16Array;
  udMove: Uint16Array;
  spMove: Uint16Array;
} | null = null;

function buildMoveTables() {
  if (tables) return tables;
  const geoms = getMoveGeoms();
  const twistMove = new Uint16Array(N_TWIST * 18);
  const flipMove = new Uint16Array(N_FLIP * 18);
  const sliceMove = new Uint16Array(N_SLICE * 18);
  const cpMove = new Uint16Array(N_CP * 10);
  const udMove = new Uint16Array(N_UD * 10);
  const spMove = new Uint16Array(N_SP * 10);

  for (let m = 0; m < 18; m++) {
    const mg = geoms[m];
    for (let t = 0; t < N_TWIST; t++) {
      const co = twistUnrank(t);
      const nco = new Array(8).fill(0);
      for (let s = 0; s < 8; s++) {
        const tr = mg.cornerCo[s][co[s]];
        nco[tr[0]] = tr[1];
      }
      let nt = 0;
      for (let i = 0; i < 7; i++) nt = nt * 3 + nco[i];
      twistMove[t * 18 + m] = nt;
    }
    for (let f = 0; f < N_FLIP; f++) {
      const eo = flipUnrank(f);
      const neo = new Array(12).fill(0);
      for (let s = 0; s < 12; s++) {
        const tr = mg.edgeEo[s][eo[s]];
        neo[tr[0]] = tr[1];
      }
      let nf = 0;
      for (let i = 0; i < 11; i++) nf = nf * 2 + neo[i];
      flipMove[f * 18 + m] = nf;
    }
    for (let sl = 0; sl < N_SLICE; sl++) {
      const set = combinationUnrank(sl, 12, 4);
      const nset = set.map((s) => mg.edgeSlotMap[s]).sort((a, b) => a - b);
      sliceMove[sl * 18 + m] = combinationRank(nset, 12, 4);
    }
  }

  for (let g = 0; g < 10; g++) {
    const m = G1_MOVES[g];
    const mg = geoms[m];
    for (let c = 0; c < N_CP; c++) {
      const p = permUnrank(c, 8);
      const np = new Array(8).fill(0);
      for (let s = 0; s < 8; s++) np[mg.cornerSlotMap[s]] = p[s];
      cpMove[c * 10 + g] = permRank(np);
    }
    for (let u = 0; u < N_UD; u++) {
      const p = permUnrank(u, 8);
      const np = new Array(8).fill(0);
      for (let s = 0; s < 8; s++) {
        const t = mg.edgeSlotMap[s];
        if (t < 8) np[t] = p[s];
      }
      udMove[u * 10 + g] = permRank(np);
    }
    for (let s = 0; s < N_SP; s++) {
      const p = permUnrank(s, 4);
      const np = new Array(4).fill(0);
      for (let i = 0; i < 4; i++) {
        const slot = 8 + i;
        const t = mg.edgeSlotMap[slot];
        if (t >= 8) np[t - 8] = p[i];
      }
      spMove[s * 10 + g] = permRank(np);
    }
  }

  tables = { twistMove, flipMove, sliceMove, cpMove, udMove, spMove };
  return tables;
}

export const SOLVED_SLICE = combinationRank([8, 9, 10, 11], 12, 4);

let prun: { p1: Uint8Array; cp: Uint8Array; edge: Uint8Array } | null = null;

export function buildPruningTables(onProgress?: (frac: number, label: string) => void): void {
  if (prun) return;
  const t = buildMoveTables();
  onProgress?.(0, "phase-1 table");
  const p1 = new Uint8Array(N_FLIP * N_SLICE);
  {
    const start = 0 * N_SLICE + SOLVED_SLICE;
    const q = new Int32Array(N_FLIP * N_SLICE);
    let qh = 0, qt = 0;
    q[qt++] = start;
    p1[start] = 0;
    const dist = new Uint8Array(N_FLIP * N_SLICE);
    dist[start] = 0;
    while (qh < qt) {
      const cur = q[qh++];
      const f = Math.floor(cur / N_SLICE);
      const s = cur % N_SLICE;
      const d = dist[cur];
      for (let m = 0; m < 18; m++) {
        const nf = t.flipMove[f * 18 + m];
        const ns = t.sliceMove[s * 18 + m];
        const ni = nf * N_SLICE + ns;
        if (dist[ni] === 0 && ni !== start) {
          dist[ni] = d + 1;
          q[qt++] = ni;
        }
      }
    }
    for (let i = 0; i < p1.length; i++) p1[i] = dist[i];
  }
  onProgress?.(0.5, "phase-2 tables");
  const cp = new Uint8Array(N_CP);
  {
    const dist = new Uint8Array(N_CP);
    const q = new Int32Array(N_CP);
    let qh = 0, qt = 0;
    dist[0] = 0;
    q[qt++] = 0;
    while (qh < qt) {
      const cur = q[qh++];
      const d = dist[cur];
      for (let g = 0; g < 10; g++) {
        const ni = t.cpMove[cur * 10 + g];
        if (dist[ni] === 0 && ni !== 0) {
          dist[ni] = d + 1;
          q[qt++] = ni;
        }
      }
    }
    cp.set(dist);
  }
  const edge = new Uint8Array(N_UD * N_SP);
  {
    const dist = new Uint8Array(N_UD * N_SP);
    const q = new Int32Array(N_UD * N_SP);
    let qh = 0, qt = 0;
    dist[0] = 0;
    q[qt++] = 0;
    while (qh < qt) {
      const cur = q[qh++];
      const u = Math.floor(cur / N_SP);
      const s = cur % N_SP;
      const d = dist[cur];
      for (let g = 0; g < 10; g++) {
        const nu = t.udMove[u * 10 + g];
        const ns = t.spMove[s * 10 + g];
        const ni = nu * N_SP + ns;
        if (dist[ni] === 0 && ni !== 0) {
          dist[ni] = d + 1;
          q[qt++] = ni;
        }
      }
    }
    edge.set(dist);
  }
  prun = { p1, cp, edge };
  onProgress?.(1, "done");
}

export function serializeKociembaTables() {
  buildMoveTables();
  ensurePruning();
  return {
    twistMove: tables!.twistMove.buffer,
    flipMove: tables!.flipMove.buffer,
    sliceMove: tables!.sliceMove.buffer,
    cpMove: tables!.cpMove.buffer,
    udMove: tables!.udMove.buffer,
    spMove: tables!.spMove.buffer,
    p1: prun!.p1.buffer,
    cp: prun!.cp.buffer,
    edge: prun!.edge.buffer,
  };
}

export function deserializeKociembaTables(d: {
  twistMove: ArrayBuffer; flipMove: ArrayBuffer; sliceMove: ArrayBuffer;
  cpMove: ArrayBuffer; udMove: ArrayBuffer; spMove: ArrayBuffer;
  p1: ArrayBuffer; cp: ArrayBuffer; edge: ArrayBuffer;
}) {
  tables = {
    twistMove: new Uint16Array(d.twistMove),
    flipMove: new Uint16Array(d.flipMove),
    sliceMove: new Uint16Array(d.sliceMove),
    cpMove: new Uint16Array(d.cpMove),
    udMove: new Uint16Array(d.udMove),
    spMove: new Uint16Array(d.spMove),
  };
  prun = {
    p1: new Uint8Array(d.p1),
    cp: new Uint8Array(d.cp),
    edge: new Uint8Array(d.edge),
  };
}

function ensurePruning() {
  if (!prun) buildPruningTables();
  return prun!;
}

interface P1State { twist: number; flip: number; slice: number; }

function p1Goal(s: P1State): boolean {
  return s.twist === 0 && s.flip === 0 && s.slice === SOLVED_SLICE;
}

function p1Heuristic(s: P1State): number {
  return ensurePruning().p1[s.flip * N_SLICE + s.slice];
}

function p1Apply(s: P1State, m: number): P1State {
  const t = tables!;
  return {
    twist: t.twistMove[s.twist * 18 + m],
    flip: t.flipMove[s.flip * 18 + m],
    slice: t.sliceMove[s.slice * 18 + m],
  };
}

function moveFace(m: number): number {
  return Math.floor(m / 3);
}
function moveAngle(m: number): number {
  return m % 3 + 1;
}

function idaStarP1(
  start: P1State,
  maxDepth: number,
  path: number[],
  lastMove: number,
  stats: { nodes: number },
  deadline: number,
  onSolution: (path: number[]) => boolean,
): boolean {
  const t0 = stats.nodes;
  void t0;
  const h = p1Heuristic(start);
  const g = path.length;
  if (p1Goal(start) && g > 0) {
    return onSolution([...path]);
  }
  if (g + h > maxDepth) return false;
  if (Date.now() > deadline) return true;
  for (let m = 0; m < 18; m++) {
    if (lastMove >= 0) {
      if (moveFace(m) === moveFace(lastMove)) continue;
      if (moveAngle(lastMove) === 2 && moveAngle(m) === 1 && moveFace(m) === moveFace(lastMove)) continue;
    }
    stats.nodes++;
    const ns = p1Apply(start, m);
    path.push(m);
    const stop = idaStarP1(ns, maxDepth, path, m, stats, deadline, onSolution);
    path.pop();
    if (stop) return true;
  }
  return false;
}

interface P2State { cp: number; ud: number; sp: number; }

function p2Goal(s: P2State): boolean {
  return s.cp === 0 && s.ud === 0 && s.sp === 0;
}

function p2Heuristic(s: P2State): number {
  const p = ensurePruning();
  const a = p.cp[s.cp];
  const b = p.edge[s.ud * N_SP + s.sp];
  return Math.max(a, b);
}

function p2Apply(s: P2State, g: number): P2State {
  const t = tables!;
  const m = G1_MOVES[g];
  void m;
  return {
    cp: t.cpMove[s.cp * 10 + g],
    ud: t.udMove[s.ud * 10 + g],
    sp: t.spMove[s.sp * 10 + g],
  };
}

function idaStarP2(
  start: P2State,
  maxDepth: number,
  path: number[],
  lastMove: number,
  stats: { nodes: number },
  deadline: number,
): number[] | null {
  const h = p2Heuristic(start);
  const g = path.length;
  if (p2Goal(start)) return [...path];
  if (g + h > maxDepth) return null;
  if (Date.now() > deadline) return null;
  for (let m = 0; m < 10; m++) {
    if (lastMove >= 0 && G1_MOVES[m] === G1_MOVES[lastMove]) continue;
    if (lastMove >= 0) {
      const lf = Math.floor(G1_MOVES[lastMove] / 3);
      const mf = Math.floor(G1_MOVES[m] / 3);
      if (lf === mf) continue;
    }
    stats.nodes++;
    const ns = p2Apply(start, m);
    path.push(m);
    const r = idaStarP2(ns, maxDepth, path, m, stats, deadline);
    path.pop();
    if (r) return r;
  }
  return null;
}

function coordsFromCubies(cs: CubieState) {
  let twist = 0;
  for (let i = 0; i < 7; i++) twist = twist * 3 + cs.co[i];
  let flip = 0;
  for (let i = 0; i < 11; i++) flip = flip * 2 + cs.eo[i];
  const sliceSet = new Set<number>();
  for (let s = 0; s < 12; s++) if (cs.ep[s] >= 8) sliceSet.add(s);
  const slice = combinationRank([...sliceSet].sort((a, b) => a - b), 12, 4);
  const cp = permRank(cs.cp);
  const udP = UD_EDGE_SLOTS.map((s) => cs.ep[s]);
  const ud = permRank(udP);
  const spP = SLICE_EDGE_SLOTS.map((s) => cs.ep[s] - 8);
  const sp = permRank(spP);
  return { twist, flip, slice, cp, ud, sp };
}

export function solveTwoPhase(cs: CubieState, opts?: { timeLimitMs?: number; maxSolutions?: number }): SolveResult | null {
  buildMoveTables();
  ensurePruning();
  const start = coordsFromCubies(cs);
  const stats = { nodes: 0 };
  const t0 = Date.now();
  const deadline = t0 + (opts?.timeLimitMs ?? 20000);
  const maxSolutions = opts?.maxSolutions ?? 400;

  let best: number[] | null = null;
  let bestLen = Infinity;
  let solCount = 0;

  const p1start: P1State = { twist: start.twist, flip: start.flip, slice: start.slice };
  const h0 = p1Heuristic(p1start);

  for (let depth = Math.max(h0, 1); depth <= 12 && Date.now() < deadline; depth++) {
    const path: number[] = [];
    let stopAll = false;
    idaStarP1(p1start, depth, path, -1, stats, deadline, (p1path) => {
      solCount++;
      if (solCount > maxSolutions) { stopAll = true; return true; }
      const d1 = p1path.length;
      if (d1 >= bestLen) return false;
      let cubie = cs;
      const geoms = getMoveGeoms();
      for (const m of p1path) {
        cubie = applyCubieMove(cubie, geoms[m]);
      }
      const c2 = coordsFromCubies(cubie);
      const p2start: P2State = { cp: c2.cp, ud: c2.ud, sp: c2.sp };
      const remaining = Math.min(18, bestLen - d1 - 1);
      if (remaining < p2Heuristic(p2start)) return false;
      const p2stats = { nodes: 0 };
      const p2path = idaStarP2(p2start, remaining, [], -1, p2stats, deadline);
      stats.nodes += p2stats.nodes;
      if (p2path) {
        const total = d1 + p2path.length;
        if (total < bestLen) {
          bestLen = total;
          best = [...p1path.map((m) => m), ...p2path.map((g) => G1_MOVES[g])];
        }
      }
      return stopAll;
    });
    if (stopAll || bestLen <= depth + 1) break;
    if (best && bestLen <= depth + p2Heuristic({ cp: start.cp, ud: start.ud, sp: start.sp })) break;
  }

  if (!best) return null;
  const moves = (best as number[]).map((m) => BASIC_MOVE_NAMES[m]);
  const simplified = simplifyMoves(moves);
  return {
    moves: simplified,
    stats: {
      nodes: stats.nodes,
      timeMs: Date.now() - t0,
      phase1Moves: 0,
      phase2Moves: 0,
    },
  };
}

function applyCubieMove(cs: CubieState, mg: MoveGeom): CubieState {
  const ncp = new Array(8).fill(0);
  const nco = new Array(8).fill(0);
  const nep = new Array(12).fill(0);
  const neo = new Array(12).fill(0);
  for (let s = 0; s < 8; s++) {
    const tr = mg.cornerCo[s][cs.co[s]];
    ncp[tr[0]] = cs.cp[s];
    nco[tr[0]] = tr[1];
  }
  for (let s = 0; s < 12; s++) {
    const tr = mg.edgeEo[s][cs.eo[s]];
    nep[tr[0]] = cs.ep[s];
    neo[tr[0]] = tr[1];
  }
  return { cp: ncp, co: nco, ep: nep, eo: neo };
}

export function simplifyMoves(moves: string[]): string[] {
  const out: string[] = [];
  for (const m of moves) {
    const face = m.replace(/[^A-Z]/g, "");
    const last = out[out.length - 1];
    if (last) {
      const lface = last.replace(/[^A-Z]/g, "");
      if (lface === face) {
        const lmod = last.slice(face.length);
        const mmod = m.slice(face.length);
        const lq = lmod === "2" ? 2 : lmod === "'" ? 3 : 1;
        const mq = mmod === "2" ? 2 : mmod === "'" ? 3 : 1;
        const sum = (lq + mq) % 4;
        if (sum === 0) { out.pop(); continue; }
        out.pop();
        out.push(face + (sum === 2 ? "2" : sum === 3 ? "'" : ""));
        continue;
      }
    }
    out.push(m);
  }
  return out;
}
