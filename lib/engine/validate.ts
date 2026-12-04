import { faceletsToCubies } from "./cubie";

export interface ValidationResult {
  ok: boolean;
  errors: string[];
}

function parityOfPerm(p: number[]): number {
  const n = p.length;
  const seen = new Array(n).fill(false);
  let swaps = 0;
  for (let i = 0; i < n; i++) {
    if (seen[i]) continue;
    let j = i;
    let len = 0;
    while (!seen[j]) {
      seen[j] = true;
      j = p[j];
      len++;
    }
    if (len > 0) swaps += len - 1;
  }
  return swaps % 2;
}

const COLOR_NAMES = ["white", "red", "green", "yellow", "orange", "blue"];

function checkColorCounts(facelets: ArrayLike<number>, n: number): string[] {
  const errors: string[] = [];
  const count = 6 * n * n;
  const counts = new Array(6).fill(0);
  for (let i = 0; i < count; i++) counts[facelets[i] % 6]++;
  const expected = count / 6;
  for (let c = 0; c < 6; c++) {
    if (counts[c] !== expected) {
      errors.push(`Color counts are wrong: expected ${expected} ${COLOR_NAMES[c]} stickers, found ${counts[c]}.`);
    }
  }
  return errors;
}

function validate3x3(facelets: ArrayLike<number>): ValidationResult {
  const errors = checkColorCounts(facelets, 3);
  if (errors.length > 0) return { ok: false, errors };
  const cs = faceletsToCubies(facelets, 3);
  if (!cs) {
    return { ok: false, errors: ["Some stickers don't form valid corners or edges. Check that each cubie has the right colors."] };
  }
  const cpSet = new Set(cs.cp);
  const epSet = new Set(cs.ep);
  if (cpSet.size !== 8 || epSet.size !== 12) {
    return { ok: false, errors: ["Some pieces are duplicated or missing. Recolor stickers so every piece appears exactly once."] };
  }
  const twistSum = cs.co.reduce((a, b) => a + b, 0) % 3;
  if (twistSum !== 0) {
    errors.push("One corner is twisted on its own. Recolor its stickers.");
  }
  const flipSum = cs.eo.reduce((a, b) => a + b, 0) % 2;
  if (flipSum !== 0) {
    errors.push("One edge is flipped on its own. Recolor its stickers.");
  }
  const cpPar = parityOfPerm(cs.cp);
  const epPar = parityOfPerm(cs.ep);
  if (cpPar !== epPar) {
    errors.push("Corner and edge permutations have mismatched parity, which can't happen on a real cube. Two pieces are probably swapped.");
  }
  return { ok: errors.length === 0, errors };
}

function validate2x2(facelets: ArrayLike<number>): ValidationResult {
  const errors = checkColorCounts(facelets, 2);
  if (errors.length > 0) return { ok: false, errors };
  const cs = faceletsToCubies(facelets, 2);
  if (!cs) {
    return { ok: false, errors: ["Some stickers don't form valid corners. Check each corner's colors."] };
  }
  const cpSet = new Set(cs.cp);
  if (cpSet.size !== 8) {
    return { ok: false, errors: ["Some corners are duplicated or missing."] };
  }
  const twistSum = cs.co.reduce((a, b) => a + b, 0) % 3;
  if (twistSum !== 0) {
    errors.push("One corner is twisted on its own. Recolor its stickers.");
  }
  return { ok: errors.length === 0, errors };
}

function validateCountsOnly(facelets: ArrayLike<number>, n: number): ValidationResult {
  const errors = checkColorCounts(facelets, n);
  return { ok: errors.length === 0, errors };
}

export function validateCube(facelets: ArrayLike<number>, n: number): ValidationResult {
  if (n === 3) return validate3x3(facelets);
  if (n === 2) return validate2x2(facelets);
  return validateCountsOnly(facelets, n);
}
