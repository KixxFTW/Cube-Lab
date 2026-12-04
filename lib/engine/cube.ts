import { Vec3, v3 } from "./vec";
import { FACES, faceletCount, stickerNormal, stickerPosition, faceOfNormal, rotateVec } from "./faces";

export interface Move {
  axis: Vec3;
  angle: number;
  layers: number[];
  label: string;
}

export interface StickerGeom {
  pos: Vec3;
  normal: Vec3;
}

const geomCache = new Map<number, StickerGeom[]>();
const permCache = new Map<string, Int32Array>();

export function stickerGeometry(n: number): StickerGeom[] {
  let g = geomCache.get(n);
  if (!g) {
    g = [];
    for (let f = 0; f < 6; f++) {
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          g.push({ pos: stickerPosition(f, r, c, n), normal: stickerNormal(f) });
        }
      }
    }
    geomCache.set(n, g);
  }
  return g;
}

function axisCoord(v: Vec3, axis: Vec3): number {
  return v[0] * axis[0] + v[1] * axis[1] + v[2] * axis[2];
}

export function faceletIndexFromNormalPos(n: number, normal: Vec3, pos: Vec3): number {
  const f = faceOfNormal(normal);
  if (f < 0) throw new Error("bad normal");
  const fd = FACES[f];
  const hn = n / 2;
  const d: Vec3 = [
    pos[0] - fd.normal[0] * hn,
    pos[1] - fd.normal[1] * hn,
    pos[2] - fd.normal[2] * hn,
  ];
  const cx = d[0] * fd.right[0] + d[1] * fd.right[1] + d[2] * fd.right[2];
  const cy = d[0] * fd.up[0] + d[1] * fd.up[1] + d[2] * fd.up[2];
  const col = Math.round(cx + (n - 1) / 2);
  const row = Math.round((n - 1) / 2 - cy);
  return f * n * n + row * n + col;
}

export function movePermutation(n: number, move: Move): Int32Array {
  const key = `${n}|${move.label}|${move.axis.join(",")}|${move.angle}|${move.layers.join(",")}`;
  const cached = permCache.get(key);
  if (cached) return cached;
  const geom = stickerGeometry(n);
  const count = faceletCount(n);
  const perm = new Int32Array(count);
  const layerSet = new Set(move.layers);
  const maxCoord = (n - 1) / 2;
  for (let i = 0; i < count; i++) {
    const g = geom[i];
    const raw = axisCoord(g.pos, move.axis);
    const coord = Math.max(-maxCoord, Math.min(maxCoord, raw));
    let dest = i;
    if (layerSet.has(coord)) {
      const np = rotateVec(g.pos, move.axis, -move.angle);
      const nn = rotateVec(g.normal, move.axis, -move.angle);
      dest = faceletIndexFromNormalPos(n, nn, np);
    }
    perm[i] = dest;
  }
  permCache.set(key, perm);
  return perm;
}

export class CubeState {
  readonly n: number;
  stickers: Uint8Array;
  history: Move[] = [];
  future: Move[] = [];

  constructor(n: number, stickers?: ArrayLike<number>) {
    this.n = n;
    const count = faceletCount(n);
    this.stickers = new Uint8Array(count);
    if (stickers) {
      for (let i = 0; i < count; i++) this.stickers[i] = ((stickers[i] % 6) + 6) % 6;
    } else {
      for (let f = 0; f < 6; f++) {
        for (let i = 0; i < n * n; i++) this.stickers[f * n * n + i] = f;
      }
    }
  }

  static solved(n: number): CubeState {
    return new CubeState(n);
  }

  clone(): CubeState {
    const c = new CubeState(this.n);
    c.stickers.set(this.stickers);
    c.history = [...this.history];
    c.future = [...this.future];
    return c;
  }

  isSolved(): boolean {
    const n = this.n;
    for (let f = 0; f < 6; f++) {
      const base = f * n * n;
      for (let i = 0; i < n * n; i++) {
        if (this.stickers[base + i] !== f) return false;
      }
    }
    return true;
  }

  applyMove(move: Move): void {
    const perm = movePermutation(this.n, move);
    const next = new Uint8Array(this.stickers.length);
    for (let i = 0; i < perm.length; i++) next[perm[i]] = this.stickers[i];
    this.stickers = next;
    this.history.push(move);
    this.future = [];
  }

  applySequence(moves: Move[]): void {
    for (const m of moves) this.applyMove(m);
  }

  private applyPerm(move: Move, inverse: boolean): void {
    const m = inverse
      ? { ...move, angle: move.angle === 2 ? 2 : 4 - move.angle }
      : move;
    const perm = movePermutation(this.n, m);
    const next = new Uint8Array(this.stickers.length);
    for (let i = 0; i < perm.length; i++) next[perm[i]] = this.stickers[i];
    this.stickers = next;
  }

  undo(): Move | null {
    const m = this.history.pop();
    if (!m) return null;
    this.applyPerm(m, true);
    this.future.push(m);
    return m;
  }

  redo(): Move | null {
    const m = this.future.pop();
    if (!m) return null;
    this.applyPerm(m, false);
    this.history.push(m);
    return m;
  }

  scrambleMoves(count: number, rng: () => number = Math.random, allowedLabels?: string[]): Move[] {
    const allowed = allowedLabels ? new Set(allowedLabels) : null;
    const moves = legalMovesFor(this.n).filter(
      (m) => (!allowed ? /^[URFDLB]('2?)?$/.test(m.label) : allowed.has(m.label)),
    );
    const out: Move[] = [];
    let lastFace = "";
    while (out.length < count) {
      const m = moves[Math.floor(rng() * moves.length)];
      const face = m.label.replace(/[^A-Z]/g, "");
      if (face === lastFace) continue;
      out.push(m);
      lastFace = face;
    }
    return out;
  }

  scramble(count: number, rng: () => number = Math.random, allowedLabels?: string[]): Move[] {
    const out = this.scrambleMoves(count, rng, allowedLabels);
    this.applySequence(out);
    return out;
  }

  toFacelets(): number[] {
    return Array.from(this.stickers);
  }

  static fromFacelets(n: number, facelets: ArrayLike<number>): CubeState {
    return new CubeState(n, facelets);
  }
}

const legalCache = new Map<number, Move[]>();

export function legalMovesFor(n: number): Move[] {
  const cached = legalCache.get(n);
  if (cached) return cached;
  const moves = buildLegalMoves(n);
  legalCache.set(n, moves);
  return moves;
}

function allLayerCoords(n: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push(i - (n - 1) / 2);
  return out;
}

function buildLegalMoves(n: number): Move[] {
  const moves: Move[] = [];
  const faces: Array<[string, Vec3]> = [
    ["U", v3(0, 1, 0)],
    ["D", v3(0, -1, 0)],
    ["R", v3(1, 0, 0)],
    ["L", v3(-1, 0, 0)],
    ["F", v3(0, 0, 1)],
    ["B", v3(0, 0, -1)],
  ];
  for (const [name, normal] of faces) {
    const layer = (n - 1) / 2;
    for (const suffix of ["", "'", "2"]) {
      moves.push({ axis: normal, angle: suffix === "2" ? 2 : suffix === "'" ? 3 : 1, layers: [layer], label: name + suffix });
    }
    if (n >= 3) {
      const inner = (n - 1) / 2 - 1;
      for (const suffix of ["w", "w'", "w2"]) {
        moves.push({ axis: normal, angle: suffix === "w2" ? 2 : suffix === "w'" ? 3 : 1, layers: [layer, inner], label: name + suffix });
      }
    }
  }
  const slices: Array<[string, Vec3]> = [
    ["M", v3(1, 0, 0)],
    ["E", v3(0, 1, 0)],
    ["S", v3(0, 0, 1)],
  ];
  for (const [name, axis] of slices) {
    const coord = n % 2 === 1 ? 0 : -0.5;
    for (const suffix of ["", "'", "2"]) {
      moves.push({ axis, angle: suffix === "2" ? 2 : suffix === "'" ? 3 : 1, layers: [coord], label: name + suffix });
    }
  }
  const rots: Array<[string, Vec3]> = [
    ["x", v3(1, 0, 0)],
    ["y", v3(0, 1, 0)],
    ["z", v3(0, 0, 1)],
  ];
  for (const [name, axis] of rots) {
    for (const suffix of ["", "'", "2"]) {
      moves.push({ axis, angle: suffix === "2" ? 2 : suffix === "'" ? 3 : 1, layers: allLayerCoords(n), label: name + suffix });
    }
  }
  return moves;
}

export function parseMove(n: number, token: string): Move | null {
  const t = token.trim();
  if (!t) return null;
  const moves = legalMovesFor(n);
  const exact = moves.find((m) => m.label === t);
  if (exact) return exact;
  const lower = t.toLowerCase();
  if (/^[xyz]$|^[xyz]'$|^[xyz]2$/.test(lower)) {
    return moves.find((m) => m.label === lower) ?? null;
  }
  return null;
}

export function moveAxisKey(m: Move): string {
  return `${m.axis[0]},${m.axis[1]},${m.axis[2]}`;
}
