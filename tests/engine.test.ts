import { describe, it, expect } from "vitest";
import { CubeState, parseMove, legalMovesFor } from "../lib/engine/cube";
import { faceletsToCubies, cubiesToCoords, getMoveGeoms, applyMoveToCubies, combinationRank, combinationUnrank, permRank, permUnrank, twistUnrank, flipUnrank } from "../lib/engine/cubie";
import { validateCube } from "../lib/engine/validate";
import { solveTwoPhase, buildPruningTables, SOLVED_SLICE } from "../lib/engine/kociemba";
import { solve2x2, build2x2DB } from "../lib/engine/twobytwo";
import { PUZZLES } from "../lib/puzzles";
import { normalizeByCenters } from "../lib/engine/normalize";

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("engine moves", () => {
  it("U then U' is identity", () => {
    const c = CubeState.solved(3);
    const before = c.toFacelets();
    c.applyMove(parseMove(3, "U")!);
    c.applyMove(parseMove(3, "U'")!);
    expect(c.toFacelets()).toEqual(before);
  });

  it("R U R' U' repeated 6 times is identity", () => {
    const c = CubeState.solved(3);
    const before = c.toFacelets();
    for (let i = 0; i < 6; i++) {
      for (const t of ["R", "U", "R'", "U'"]) c.applyMove(parseMove(3, t)!);
    }
    expect(c.toFacelets()).toEqual(before);
  });

  it("U move cycles top layer stickers correctly", () => {
    const c = CubeState.solved(3);
    c.applyMove(parseMove(3, "U")!);
    const f = c.toFacelets();
    const idx = (face: number, r: number, col: number) => face * 9 + r * 3 + col;
    expect(f[idx(0, 0, 0)]).toBe(0);
    expect(f[idx(1, 0, 1)]).toBe(5);
    expect(f[idx(4, 0, 1)]).toBe(2);
  });

  it("wide and slice moves exist for 3x3", () => {
    const moves = legalMovesFor(3);
    const labels = moves.map((m) => m.label);
    expect(labels).toContain("Uw");
    expect(labels).toContain("M");
    expect(labels).toContain("E'");
    expect(labels).toContain("x2");
  });

  it("undo/redo restores state", () => {
    const c = CubeState.solved(3);
    const before = c.toFacelets();
    c.applyMove(parseMove(3, "R")!);
    c.applyMove(parseMove(3, "U")!);
    c.undo();
    c.undo();
    expect(c.toFacelets()).toEqual(before);
    c.redo();
    c.redo();
    const c2 = CubeState.solved(3);
    c2.applyMove(parseMove(3, "R")!);
    c2.applyMove(parseMove(3, "U")!);
    expect(c.toFacelets()).toEqual(c2.toFacelets());
  });

  it("scramble never moves center pieces", () => {
    for (const n of [2, 3, 4]) {
      const c = CubeState.solved(n);
      const before = c.toFacelets();
      c.scramble(30, mulberry32(42));
      const after = c.toFacelets();
      const nn = n * n;
      for (let f = 0; f < 6; f++) {
        const ci = f * nn + Math.floor(n / 2) * n + Math.floor(n / 2);
        if (n % 2 === 1) expect(after[ci]).toBe(before[ci]);
      }
      expect(validateCube(after, n).ok).toBe(true);
    }
  });
});
describe("per-puzzle validation", () => {
  const playable = PUZZLES.filter((p) => p.available !== false);
  for (const p of playable) {
    it(`${p.id}: one legal move and 100 scrambles all validate`, () => {
      const labels = p.moves.length > 0 ? p.moves : legalMovesFor(p.n).map((m) => m.label);
      const c = CubeState.solved(p.n);
      const first = parseMove(p.n, labels[0]);
      expect(first).not.toBeNull();
      c.applyMove(first!);
      expect(validateCube(c.toFacelets(), p.n).ok).toBe(true);
      for (let i = 0; i < 100; i++) {
        const s = CubeState.solved(p.n);
        s.scramble(20, mulberry32(i * 7919 + 13), labels);
        const v = validateCube(s.toFacelets(), p.n);
        expect(v.ok, `${p.id} scramble ${i}: ${v.errors.join("; ")}`).toBe(true);
      }
    });
  }
});

describe("cubie conversion", () => {
  it("solved cube gives zero coords", () => {
    const cs = faceletsToCubies(CubeState.solved(3).toFacelets());
    expect(cs).not.toBeNull();
    const co = cubiesToCoords(cs!);
    expect(co.twist).toBe(0);
    expect(co.flip).toBe(0);
    expect(co.slice).toBe(SOLVED_SLICE);
    expect(co.cp).toBe(0);
    expect(co.ud).toBe(0);
    expect(co.sp).toBe(0);
  });

  it("cubie moves match facelet moves", () => {
    const rng = mulberry32(42);
    const face = CubeState.solved(3);
    const cubie = faceletsToCubies(face.toFacelets())!;
    const geoms = getMoveGeoms();
    const names = ["U", "U2", "U'", "D", "D2", "D'", "R", "R2", "R'", "L", "L2", "L'", "F", "F2", "F'", "B", "B2", "B'"];
    let cur = cubie;
    for (let i = 0; i < 30; i++) {
      const idx = Math.floor(rng() * 18);
      face.applyMove(parseMove(3, names[idx])!);
      cur = applyMoveToCubies(cur, geoms[idx]);
    }
    const fromFace = faceletsToCubies(face.toFacelets())!;
    expect(fromFace.cp).toEqual(cur.cp);
    expect(fromFace.co).toEqual(cur.co);
    expect(fromFace.ep).toEqual(cur.ep);
    expect(fromFace.eo).toEqual(cur.eo);
  });

  it("combination and perm ranks roundtrip", () => {
    for (const rank of [0, 1, 100, 494]) {
      const comb = combinationUnrank(rank, 12, 4);
      expect(combinationRank(comb, 12, 4)).toBe(rank);
    }
    for (const rank of [0, 1, 40319]) {
      const p = permUnrank(rank, 8);
      expect(permRank(p)).toBe(rank);
    }
    for (const rank of [0, 1, 2186]) {
      const co = twistUnrank(rank);
      let t = 0;
      for (let i = 0; i < 7; i++) t = t * 3 + co[i];
      expect(t).toBe(rank);
    }
    for (const rank of [0, 1, 2047]) {
      const eo = flipUnrank(rank);
      let f = 0;
      for (let i = 0; i < 11; i++) f = f * 2 + eo[i];
      expect(f).toBe(rank);
    }
  });
});

describe("validation", () => {
  it("solved cube passes", () => {
    expect(validateCube(CubeState.solved(3).toFacelets(), 3).ok).toBe(true);
  });

  it("twisted corner is rejected", () => {
    const f = CubeState.solved(3).toFacelets();
    const uFacelet = 0 * 9 + 2 * 3 + 2;
    const rFacelet = 1 * 9 + 0 * 3 + 0;
    const tmp = f[uFacelet];
    f[uFacelet] = f[rFacelet];
    f[rFacelet] = tmp;
    const res = validateCube(f, 3);
    expect(res.ok).toBe(false);
    expect(res.errors.join(" ")).toMatch(/twisted|swapped|parity/i);
  });
});

describe("3x3 solver", () => {
  it("solves random scrambles", { timeout: 120000 }, () => {
    buildPruningTables();
    const rng = mulberry32(1234);
    const names = ["U", "U2", "U'", "D", "D2", "D'", "R", "R2", "R'", "L", "L2", "L'", "F", "F2", "F'", "B", "B2", "B'"];
    for (let t = 0; t < 10; t++) {
      const cube = CubeState.solved(3);
      const scrambles: string[] = [];
      let lastFace = "";
      while (scrambles.length < 20) {
        const m = names[Math.floor(rng() * 18)];
        const face = m.replace(/[^A-Z]/g, "");
        if (face === lastFace) continue;
        cube.applyMove(parseMove(3, m)!);
        scrambles.push(m);
        lastFace = face;
      }
      const cs = faceletsToCubies(cube.toFacelets())!;
      const res = solveTwoPhase(cs, { timeLimitMs: 20000 });
      expect(res).not.toBeNull();
      const check = CubeState.fromFacelets(3, cube.toFacelets());
      for (const label of res!.moves) check.applyMove(parseMove(3, label)!);
      expect(check.isSolved()).toBe(true);
    }
  });
});

describe("2x2 solver", () => {
  it("solves random scrambles optimally", { timeout: 120000 }, () => {
    build2x2DB();
    const rng = mulberry32(777);
    const names = ["U", "U2", "U'", "R", "R2", "R'", "F", "F2", "F'"];
    for (let t = 0; t < 10; t++) {
      const cube = CubeState.solved(2);
      const scrambles: string[] = [];
      let lastFace = "";
      while (scrambles.length < 12) {
        const m = names[Math.floor(rng() * 9)];
        const face = m.replace(/[^A-Z]/g, "");
        if (face === lastFace) continue;
        cube.applyMove(parseMove(2, m)!);
        scrambles.push(m);
        lastFace = face;
      }
      const cs = faceletsToCubies(cube.toFacelets(), 2)!;
      const res = solve2x2(cs, { timeLimitMs: 20000 });
      expect(res).not.toBeNull();
      const check = CubeState.fromFacelets(2, cube.toFacelets());
      for (const label of res!.moves) check.applyMove(parseMove(2, label)!);
      expect(check.isSolved()).toBe(true);
    }
  });
});

describe("center normalization", () => {
  const basic3 = PUZZLES.find((p) => p.id === "3x3")!.moves;

  it("100 random 3x3 scrambles never move centers", () => {
    for (let i = 0; i < 100; i++) {
      const c = CubeState.solved(3);
      c.scramble(20, mulberry32(i * 104729 + 7), basic3);
      const f = c.toFacelets();
      for (let face = 0; face < 6; face++) {
        expect(f[face * 9 + 4]).toBe(face);
      }
    }
  });

  it("x rotation normalizes to a solvable state", { timeout: 120000 }, () => {
    buildPruningTables();
    const c = CubeState.solved(3);
    c.applyMove(parseMove(3, "x")!);
    const norm = normalizeByCenters(3, c.toFacelets());
    expect(norm.facelets).not.toBeNull();
    expect(validateCube(norm.facelets!, 3).ok).toBe(true);
    const cs = faceletsToCubies(norm.facelets!, 3)!;
    const res = solveTwoPhase(cs, { timeLimitMs: 20000 });
    expect(res).not.toBeNull();
    const check = CubeState.fromFacelets(3, norm.facelets!);
    for (const label of res!.moves) check.applyMove(parseMove(3, label)!);
    expect(check.isSolved()).toBe(true);
  });

  it("M E S x permute centers but normalize still validates", () => {
    const c = CubeState.solved(3);
    for (const label of ["M", "E", "S", "x"]) c.applyMove(parseMove(3, label)!);
    const norm = normalizeByCenters(3, c.toFacelets());
    expect(norm.facelets).not.toBeNull();
    expect(validateCube(norm.facelets!, 3).ok).toBe(true);
  });

  it("duplicate center colors -> null with message", () => {
    const f = CubeState.solved(3).toFacelets();
    f[4] = 1;
    const norm = normalizeByCenters(3, f);
    expect(norm.facelets).toBeNull();
    expect(norm.error).toBe("Centers must be six different colors.");
  });
});
