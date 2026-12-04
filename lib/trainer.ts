export interface TrainerCase {
  id: string;
  name: string;
  alg: string;
  tip: string;
  category: "pll" | "oll" | "f2l" | "beginner";
  moves?: string[];
}

export const PLL_CASES: TrainerCase[] = [
  { id: "pll-aa", name: "Aa", alg: "R' F R' B2 R F' R' B2 R2", tip: "Right trigger then left trigger, mirrored.", category: "pll" },
  { id: "pll-ab", name: "Ab", alg: "R B' R F2 R' B R F2 R2", tip: "Mirror of Aa.", category: "pll" },
  { id: "pll-ra", name: "Ra", alg: "R U' R' U' R U R D R' U' R D'", tip: "U' R' U' R U R D then mirror.", category: "pll" },
  { id: "pll-rb", name: "Rb", alg: "R U R' U R U2 R'", tip: "Short one — watch the U2.", category: "pll" },
  { id: "pll-e", name: "E", alg: "R B' R' F R B R' F'", tip: "Two adjacent swaps.", category: "pll" },
  { id: "pll-h", name: "H", alg: "R2 U2 R U2 R2 U2 R2 U2", tip: "All edges swap — long but rhythmic.", category: "pll" },
  { id: "pll-ja", name: "Ja", alg: "R U R' F R U R' U' R' F' R2 U' R' U'", tip: "F setup, sexy moves, F' finish.", category: "pll" },
  { id: "pll-jb", name: "Jb", alg: "R' U' R U' R' F' R2 U' R U' R' F R F'", tip: "Mirror of Ja.", category: "pll" },
  { id: "pll-t", name: "T", alg: "R U R' U' R' F R F'", tip: "The most common perm.", category: "pll" },
  { id: "pll-ua", name: "Ua", alg: "R U' R U R U R U' R' U' R2", tip: "Alternating triggers, finish with R2.", category: "pll" },
  { id: "pll-ub", name: "Ub", alg: "R2 U R U R' U' R' U' R' U R'", tip: "Mirror of Ua.", category: "pll" },
  { id: "pll-z", name: "Z", alg: "M2 U M2 U2 M2 U M2", tip: "Slice moves only.", category: "pll", moves: ["U", "U'", "U2", "D", "D'", "D2", "R", "R'", "R2", "L", "L'", "L2", "F", "F'", "F2", "B", "B'", "B2", "M", "M'", "M2"] },
  { id: "pll-f", name: "F", alg: "R' F R' B2 R F' R2 B2 R2", tip: "Diagonal swap.", category: "pll" },
  { id: "pll-ga", name: "Ga", alg: "R2 U R' U R' U' R U' R2 D R' U R D'", tip: "Triggers then D setup.", category: "pll" },
  { id: "pll-gb", name: "Gb", alg: "R' U' R U D' R2 U R' U R U' R U' R2", tip: "Mirror of Ga.", category: "pll" },
  { id: "pll-gc", name: "Gc", alg: "R2 U' R U' R' U R U' R2 D' R U' R' D", tip: "Ga with U' setup.", category: "pll" },
  { id: "pll-gd", name: "Gd", alg: "R U R' U' D R2 U' R U' R' U R U' R2", tip: "Gb with U setup.", category: "pll" },
  { id: "pll-na", name: "Na", alg: "R U R' U R U R' F' R U R' U' R' F R2 U' R' U'", tip: "Long — break it into trigger chunks.", category: "pll" },
  { id: "pll-nb", name: "Nb", alg: "R' U R U R' U' R U' F R2 U' R U' R' U R U R' F'", tip: "Mirror of Na.", category: "pll" },
  { id: "pll-v", name: "V", alg: "R' U R' U' R U' R' U R U R' U' R'", tip: "Alternating R and R' triggers.", category: "pll" },
  { id: "pll-y", name: "Y", alg: "F R U' R' U' R U R' F' R U R' U' R' F R F'", tip: "F setup, triggers, F finish.", category: "pll" },
];

export const OLL_CASES: TrainerCase[] = [
  { id: "oll-cross", name: "Cross (line/L-shape)", alg: "F R U R' U' F'", tip: "F, sexy move, F' — makes the yellow cross.", category: "oll" },
  { id: "oll-sune", name: "Sune (headlights)", alg: "R U R' U R U2 R'", tip: "The classic corner orient — learn both directions.", category: "oll" },
  { id: "oll-anti-sune", name: "Anti-Sune", alg: "R U2 R' U' R U' R'", tip: "Mirror of Sune for the other corner case.", category: "oll" },
  { id: "oll-h", name: "H", alg: "R U R' U R U' R' U R U2 R'", tip: "All corners oriented, edges need work.", category: "oll" },
  { id: "oll-pi", name: "Pi", alg: "R U2 R2 U' R2 U' R2 U2 R", tip: "Watch the R2 U' R2 U' R2 rhythm.", category: "oll" },
  { id: "oll-u", name: "U", alg: "R2 D R' U2 R D' R' U2 R'", tip: "D-layer setup, U2, mirror finish.", category: "oll" },
  { id: "oll-t", name: "T", alg: "R U R' U' R' F R F'", tip: "T-shaped top — short and common.", category: "oll" },
  { id: "oll-l", name: "L-Shape", alg: "F R U R' U' F' U F R U R' U' F'", tip: "L on top — cross alg then corner fix.", category: "oll" },
];

export const F2L_CASES: TrainerCase[] = [
  { id: "f2l-basic", name: "Corner insert", alg: "R U R'", tip: "The fundamental F2L trigger.", category: "f2l" },
  { id: "f2l-corner", name: "Corner (other side)", alg: "U R U' R'", tip: "Insert with the left-hand trigger.", category: "f2l" },
  { id: "f2l-pair", name: "Edge pair", alg: "U R U' R' U' F' U F", tip: "Join corner+edge, then insert.", category: "f2l" },
  { id: "f2l-sledge", name: "Sledgehammer", alg: "R U R' U R U2 R'", tip: "Corner insert with U2 — fast trigger.", category: "f2l" },
  { id: "f2l-hedge", name: "Hedgeslammer", alg: "R U' R' U' R U' R'", tip: "Lefty version of the sledgehammer.", category: "f2l" },
];

export const TRAINER_CASES: TrainerCase[] = [...PLL_CASES, ...OLL_CASES, ...F2L_CASES];

export const CATEGORY_LABELS: Record<TrainerCase["category"], string> = {
  pll: "PLL — Permute Last Layer",
  oll: "OLL — Orient Last Layer (2-look)",
  f2l: "F2L — First Two Layers",
  beginner: "Beginner",
};

export const BEGINNER_STEPS = [
  { title: "Daisy", moves: "F R U R' U' F'", tip: "Put four edge stickers around the yellow center like a daisy." },
  { title: "White Cross", moves: "F R U R' U' F' R U R' U' F'", tip: "Solve the white cross on the bottom." },
  { title: "First Layer Corners", moves: "R U R'", tip: "Insert corners with the repeating trigger." },
  { title: "Second Layer Edges", moves: "U R U' R' U' F' U F", tip: "Insert middle-layer edges with the U R U' R' U' F' U F algorithm." },
  { title: "Last Layer Cross", moves: "F R U R' U' F'", tip: "Make the yellow cross on top." },
  { title: "Orient Last Layer", moves: "R U R' U R U2 R'", tip: "Orient the top corners." },
  { title: "Permute Last Layer", moves: "R U' R U R U R U' R' U' R2", tip: "Put the top corners in place." },
];

export interface SrsRecord {
  ease: number;
  interval: number;
  due: number;
  reps: number;
  lapses: number;
  lastMs?: number;
  bestMs?: number;
}

const SRS_KEY = "cube-lab-srs-v1";

export function loadSrs(): Record<string, SrsRecord> {
  try {
    const raw = localStorage.getItem(SRS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveSrs(data: Record<string, SrsRecord>): void {
  try {
    localStorage.setItem(SRS_KEY, JSON.stringify(data));
  } catch {}
}

export function srsUpdate(rec: SrsRecord | undefined, quality: number): SrsRecord {
  const r: SrsRecord = rec ?? { ease: 2.5, interval: 0, due: 0, reps: 0, lapses: 0 };
  if (quality < 3) {
    r.lapses++;
    r.interval = 0;
    r.due = Date.now();
    r.ease = Math.max(1.3, r.ease - 0.2);
    return r;
  }
  r.reps++;
  if (r.interval === 0) r.interval = 1;
  else if (r.interval === 1) r.interval = 3;
  else r.interval = Math.round(r.interval * r.ease);
  r.ease = Math.max(1.3, r.ease + (quality === 5 ? 0.15 : 0));
  r.due = Date.now() + r.interval * 86400000;
  return r;
}
