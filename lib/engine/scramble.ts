import type { PuzzleDef } from "../puzzles";
import { CubeState, Move } from "./cube";
import { v3 } from "./vec";

const OUTER_3 = ["U", "U'", "U2", "D", "D'", "D2", "R", "R'", "R2", "L", "L'", "L2", "F", "F'", "F2", "B", "B'", "B2"];
const OUTER_2 = ["U", "U'", "U2", "R", "R'", "R2", "F", "F'", "F2"];
const OUTER_FACE: Record<string, ReturnType<typeof v3>> = {
  U: v3(0, 1, 0),
  D: v3(0, -1, 0),
  R: v3(1, 0, 0),
  L: v3(-1, 0, 0),
  F: v3(0, 0, 1),
  B: v3(0, 0, -1),
};

function faceOf(label: string): string {
  const m = /^[UDLRFB]/.exec(label);
  return m ? m[0] : "";
}

function moveFromLabel(n: number, label: string): Move | null {
  const parsed = /^(U|D|R|L|F|B)(w?)('|2)?$/.exec(label.trim());
  if (!parsed) return null;
  const face = parsed[1];
  const wide = parsed[2] === "w";
  const suf = parsed[3] ?? "";
  if (wide && n < 4) return null;
  if (n <= 3 && (wide || !/^[UDLRFB](?:'|2)?$/.test(label))) return null;
  const axis = OUTER_FACE[face];
  if (!axis) return null;
  const layer = (n - 1) / 2;
  const layers = wide ? [layer, layer - 1] : [layer];
  const angle = suf === "2" ? 2 : suf === "'" ? 3 : 1;
  return { axis, angle, layers, label: face + (wide ? "w" : "") + suf };
}

function assertCentersUnchanged(puzzle: PuzzleDef, moves: Move[]): void {
  if (puzzle.n % 2 !== 1) return;
  const c = CubeState.solved(puzzle.n);
  const before = c.toFacelets();
  c.applySequence(moves);
  const after = c.toFacelets();
  const nn = puzzle.n * puzzle.n;
  const mid = Math.floor(puzzle.n / 2);
  for (let f = 0; f < 6; f++) {
    const idx = f * nn + mid * puzzle.n + mid;
    if (after[idx] !== before[idx]) {
      throw new Error(
        `Scramble moved center stickers on puzzle "${puzzle.id}": ${moves.map((m) => m.label).join(" ")}`,
      );
    }
  }
}

export function scramble(puzzle: PuzzleDef, n = 20, rng: () => number = Math.random): Move[] {
  const pool = puzzle.scrambleMoves;
  if (!pool || pool.length === 0) {
    throw new Error(`Puzzle "${puzzle.id}" has no scrambleMoves defined.`);
  }
  const allowed = puzzle.n === 2 ? OUTER_2 : puzzle.n === 3 ? OUTER_3 : pool;
  const labels = pool.filter((l) => allowed.includes(l));
  const moves = labels.map((l) => moveFromLabel(puzzle.n, l)).filter((m): m is Move => m !== null);
  if (moves.length === 0) {
    throw new Error(`Puzzle "${puzzle.id}" scrambleMoves produced no legal moves.`);
  }
  const out: Move[] = [];
  let lastFace = "";
  while (out.length < n) {
    const m = moves[Math.floor(rng() * moves.length)];
    const face = faceOf(m.label);
    if (!face || face === lastFace) continue;
    out.push(m);
    lastFace = face;
  }

  assertCentersUnchanged(puzzle, out);
  return out;
}
