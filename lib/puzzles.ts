export type SolverKind = "full" | "reduction" | "play";

export interface PuzzleDef {
  id: string;
  name: string;
  n: number;
  kind: SolverKind;
  kindLabel: string;
  moves: string[];
  scrambleMoves: string[];
  description: string;
  available?: boolean;
}

const BASIC3 = ["U", "U'", "U2", "D", "D'", "D2", "R", "R'", "R2", "L", "L'", "L2", "F", "F'", "F2", "B", "B'", "B2"];
const BASIC2 = ["U", "U'", "U2", "R", "R'", "R2", "F", "F'", "F2"];

function scramblePoolFor(n: number): string[] {
  if (n <= 3) return n === 2 ? BASIC2 : BASIC3;
  const faces = ["U", "D", "R", "L", "F", "B"];
  const out: string[] = [];
  for (const f of faces) {
    for (const s of ["", "'", "2"]) out.push(f + s);
    if (n >= 4) for (const s of ["w", "w'", "w2"]) out.push(f + s);
  }
  return out;
}

export const PUZZLES: PuzzleDef[] = [
  { id: "2x2", name: "2x2 Pocket Cube", n: 2, kind: "full", kindLabel: "Full solver", moves: BASIC2, scrambleMoves: BASIC2, description: "7 corners, no edges. Solved optimally by exhaustive search." },
  { id: "3x3", name: "3x3 Rubik's Cube", n: 3, kind: "full", kindLabel: "Full solver", moves: BASIC3, scrambleMoves: BASIC3, description: "Classic cube. Kociemba two-phase solver." },
  { id: "pyraminx", name: "Pyraminx", n: 4, kind: "full", kindLabel: "Full solver", moves: [], scrambleMoves: [], description: "Tetrahedral puzzle. Geometry not yet implemented.", available: false },
  { id: "skewb", name: "Skewb", n: 3, kind: "full", kindLabel: "Full solver", moves: [], scrambleMoves: [], description: "Corner-turning cube. Geometry not yet implemented.", available: false },
  { id: "4x4", name: "4x4 Rubik's Cube", n: 4, kind: "reduction", kindLabel: "Reduction solver", moves: [], scrambleMoves: scramblePoolFor(4), description: "Playable now. Reduction solver not yet implemented." },
  { id: "5x5", name: "5x5 Rubik's Cube", n: 5, kind: "reduction", kindLabel: "Reduction solver", moves: [], scrambleMoves: scramblePoolFor(5), description: "Playable now. Reduction solver not yet implemented." },
  { id: "6x6", name: "6x6 Rubik's Cube", n: 6, kind: "play", kindLabel: "Play only", moves: [], scrambleMoves: scramblePoolFor(6), description: "No solver. Play and learn." },
  { id: "7x7", name: "7x7 Rubik's Cube", n: 7, kind: "play", kindLabel: "Play only", moves: [], scrambleMoves: scramblePoolFor(7), description: "No solver. Play and learn." },
  { id: "megaminx", name: "Megaminx", n: 12, kind: "play", kindLabel: "Play only", moves: [], scrambleMoves: [], description: "Dodecahedral puzzle. Geometry not yet implemented.", available: false },
  { id: "square1", name: "Square-1", n: 3, kind: "play", kindLabel: "Play only", moves: [], scrambleMoves: [], description: "Shape-shifting puzzle. Geometry not yet implemented.", available: false },
];

export function puzzleById(id: string): PuzzleDef {
  return PUZZLES.find((p) => p.id === id) ?? PUZZLES[1];
}

export interface AlgorithmDef {
  id: string;
  name: string;
  description: string;
  puzzles: string[];
}

export const ALGORITHMS: AlgorithmDef[] = [
  { id: "twophase", name: "Two-phase (Kociemba)", description: "Fast. Reduces to a subgroup, then solves. Typically 20-24 moves.", puzzles: ["3x3"] },
  { id: "twophase-short", name: "Two-phase (shorter, slower)", description: "Tries many phase-1 solutions for a shorter total. Slower.", puzzles: ["3x3"] },
  { id: "optimal-2x2", name: "Optimal search", description: "Guaranteed shortest solution via full pattern database.", puzzles: ["2x2"] },
];
