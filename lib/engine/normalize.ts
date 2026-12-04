export interface NormalizeResult {
  facelets: number[] | null;
  error?: string;
}

export function centerIndex(n: number, face: number): number {
  const nn = n * n;
  const c = Math.floor(n / 2);
  return face * nn + c * n + c;
}

export function normalizeByCenters(n: number, facelets: ArrayLike<number>): NormalizeResult {
  if (n % 2 === 0) {
    return { facelets: Array.from(facelets).map((v) => ((v % 6) + 6) % 6) };
  }
  const centerColors = new Array(6);
  for (let f = 0; f < 6; f++) centerColors[f] = ((facelets[centerIndex(n, f)] % 6) + 6) % 6;
  const seen = new Set<number>();
  for (const c of centerColors) {
    if (seen.has(c)) {
      return { facelets: null, error: "Centers must be six different colors." };
    }
    seen.add(c);
  }
  const remap = new Array(6).fill(0);
  for (let f = 0; f < 6; f++) remap[centerColors[f]] = f;
  const out = new Array(facelets.length);
  for (let i = 0; i < facelets.length; i++) out[i] = remap[((facelets[i] % 6) + 6) % 6];
  return { facelets: out };
}
