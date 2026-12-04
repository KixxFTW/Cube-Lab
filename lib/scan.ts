import { FACES } from "./engine/faces";

export interface Lab {
  L: number;
  a: number;
  b: number;
}

export function rgbToLab(r: number, g: number, b: number): Lab {
  let rr = r / 255;
  let gg = g / 255;
  let bb = b / 255;
  rr = rr > 0.04045 ? Math.pow((rr + 0.055) / 1.055, 2.4) : rr / 12.92;
  gg = gg > 0.04045 ? Math.pow((gg + 0.055) / 1.055, 2.4) : gg / 12.92;
  bb = bb > 0.04045 ? Math.pow((bb + 0.055) / 1.055, 2.4) : bb / 12.92;
  let x = (rr * 0.4124564 + gg * 0.3575761 + bb * 0.1804375) / 0.95047;
  let y = rr * 0.2126729 + gg * 0.7151522 + bb * 0.072175;
  let z = (rr * 0.0193339 + gg * 0.119192 + bb * 0.9503041) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  x = f(x); y = f(y); z = f(z);
  return { L: 116 * y - 16, a: 500 * (x - y), b: 200 * (y - z) };
}

export function labDist(p: Lab, q: Lab): number {
  const dl = p.L - q.L;
  const da = p.a - q.a;
  const db = p.b - q.b;
  return Math.sqrt(dl * dl + da * da + db * db);
}

export function medianRgb(pixels: ArrayLike<number>, count: number): [number, number, number] {
  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];
  for (let i = 0; i < count; i++) {
    rs.push(pixels[i * 4]);
    gs.push(pixels[i * 4 + 1]);
    bs.push(pixels[i * 4 + 2]);
  }
  rs.sort((a, b) => a - b);
  gs.sort((a, b) => a - b);
  bs.sort((a, b) => a - b);
  const m = Math.floor(count / 2);
  return [rs[m], gs[m], bs[m]];
}

export interface ClassifiedSticker {
  color: number;
  confidence: number;
  lab: Lab;
}

export function classifySticker(lab: Lab, centers: Lab[]): ClassifiedSticker {
  let best = 0;
  let bestD = Infinity;
  let secondD = Infinity;
  for (let i = 0; i < centers.length; i++) {
    const d = labDist(lab, centers[i]);
    if (d < bestD) {
      secondD = bestD;
      bestD = d;
      best = i;
    } else if (d < secondD) {
      secondD = d;
    }
  }
  const confidence = secondD === Infinity ? 1 : Math.max(0, Math.min(1, (secondD - bestD) / Math.max(secondD, 1)));
  return { color: best, confidence, lab };
}

export function whiteBalance(labs: Lab[], whiteIdx = 0): Lab[] {
  const w = labs[whiteIdx];
  const avgL = labs.reduce((s, l) => s + l.L, 0) / labs.length;
  const scale = avgL > 0 ? w.L / avgL : 1;
  return labs.map((l) => ({ L: l.L / Math.max(scale, 0.2), a: l.a, b: l.b }));
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

export const CANONICAL_LABS: Lab[] = FACES.map((f) => {
  const [r, g, b] = hexToRgb(f.color);
  return rgbToLab(r, g, b);
});

export function medianLab(labs: Lab[]): Lab {
  const ls = labs.map((l) => l.L).sort((a, b) => a - b);
  const as = labs.map((l) => l.a).sort((a, b) => a - b);
  const bs = labs.map((l) => l.b).sort((a, b) => a - b);
  const m = Math.floor(labs.length / 2);
  return { L: ls[m], a: as[m], b: bs[m] };
}

function* permutations(arr: number[]): Generator<number[]> {
  if (arr.length <= 1) {
    yield arr.slice();
    return;
  }
  for (let i = 0; i < arr.length; i++) {
    const rest = [...arr.slice(0, i), ...arr.slice(i + 1)];
    for (const p of permutations(rest)) {
      yield [arr[i], ...p];
    }
  }
}

export interface FaceAssignment {
  colors: number[];
  confidence: number[];
}

export function assignFaceColors(measured: Lab[]): FaceAssignment {
  const indices = [0, 1, 2, 3, 4, 5];
  let bestPerm: number[] | null = null;
  let bestCost = Infinity;
  for (const perm of permutations(indices)) {
    let cost = 0;
    for (let i = 0; i < 6; i++) cost += labDist(measured[i], CANONICAL_LABS[perm[i]]);
    if (cost < bestCost) {
      bestCost = cost;
      bestPerm = perm;
    }
  }
  const colors = bestPerm!;
  const confidence = measured.map((lab, i) => {
    const d1 = labDist(lab, CANONICAL_LABS[colors[i]]);
    let d2 = Infinity;
    for (let j = 0; j < 6; j++) {
      if (j === colors[i]) continue;
      d2 = Math.min(d2, labDist(lab, CANONICAL_LABS[j]));
    }
    return d2 === Infinity ? 1 : Math.max(0, Math.min(1, (d2 - d1) / Math.max(d2, 1)));
  });
  return { colors, confidence };
}
