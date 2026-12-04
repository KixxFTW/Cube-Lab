import { describe, it, expect } from "vitest";
import { Subject } from "rxjs";
import { CubeState, parseMove, Move } from "../lib/engine/cube";
import { ganFaceletsToArray, arrayToGanFacelets } from "../lib/ganFacelets";
import { handleGanMoveEvent } from "../lib/ganMoves";
import type { GanCubeEvent } from "../lib/smartCube";

function randomMoves(c: CubeState, count: number, rng: () => number): Move[] {
  const labels = ["U", "U'", "U2", "D", "D'", "D2", "R", "R'", "R2", "L", "L'", "L2", "F", "F'", "F2", "B", "B'", "B2"];
  const out: Move[] = [];
  for (let i = 0; i < count; i++) {
    const m = parseMove(3, labels[Math.floor(rng() * labels.length)])!;
    out.push(m);
    c.applyMove(m);
  }
  return out;
}

describe("GAN facelet conversion", () => {
  it("round-trips for 100 random scrambles", () => {
    let seed = 42;
    const rng = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let t = 0; t < 100; t++) {
      const c = CubeState.solved(3);
      randomMoves(c, 20 + Math.floor(rng() * 30), rng);
      const str = arrayToGanFacelets(c.toFacelets());
      expect(str).toHaveLength(54);
      const back = ganFaceletsToArray(str);
      expect(back).not.toBeNull();
      expect(back).toEqual(c.toFacelets());
    }
  });

  it("rejects invalid strings", () => {
    expect(ganFaceletsToArray("UUU")).toBeNull();
    expect(ganFaceletsToArray("X".repeat(54))).toBeNull();
    expect(ganFaceletsToArray("")).toBeNull();
  });
});

describe("fake GAN connection", () => {
  it("MOVE events leave the engine matching the physical cube", () => {
    // Physical cube and app engine start solved.
    const physical = CubeState.solved(3);
    const app = CubeState.solved(3);
    const events$ = new Subject<GanCubeEvent>();
    let serial = 0;
    let lastSerial = -1;

    const emitMove = (label: string) => {
      serial = (serial + 1) % 256;
      const m = parseMove(3, label)!;
      physical.applyMove(m);
      events$.next({
        type: "MOVE",
        serial,
        face: 0,
        direction: 0,
        move: label,
        localTimestamp: null,
        cubeTimestamp: null,
        timestamp: Date.now(),
      } as GanCubeEvent);
    };

    const applied: string[] = [];
    const sub = events$.subscribe((ev) => {
      if (ev.type !== "MOVE") return;
      const { move } = handleGanMoveEvent(ev, lastSerial, 3);
      lastSerial = ev.serial;
      if (move) {
        app.applyMove(move);
        applied.push(move.label);
      }
    });

    const seq = ["R", "U'", "F2", "D", "L'", "B", "R2", "U"];
    for (const l of seq) emitMove(l);
    // Duplicate serial must be ignored.
    events$.next({
      type: "MOVE", serial, face: 0, direction: 0, move: "R", localTimestamp: null, cubeTimestamp: null, timestamp: Date.now(),
    } as GanCubeEvent);

    expect(app.toFacelets()).toEqual(physical.toFacelets());
    expect(applied).toEqual(seq);
    sub.unsubscribe();
  });

  it("FACELETS event loads physical state into the engine", () => {
    const physical = CubeState.solved(3);
    physical.applyMove(parseMove(3, "R")!);
    physical.applyMove(parseMove(3, "U'")!);
    const str = arrayToGanFacelets(physical.toFacelets());
    const arr = ganFaceletsToArray(str)!;
    const app = CubeState.fromFacelets(3, arr);
    expect(app.toFacelets()).toEqual(physical.toFacelets());
  });
});
