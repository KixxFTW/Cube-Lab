import { faceletsToCubies } from "../lib/engine/cubie";
import { solveTwoPhase, buildPruningTables, serializeKociembaTables, deserializeKociembaTables } from "../lib/engine/kociemba";
import { solve2x2, build2x2DB, serialize2x2Tables, deserialize2x2Tables } from "../lib/engine/twobytwo";
import { idbGet, idbPut } from "../lib/engine/tableCache";

export interface SolveRequest {
  type: "solve";
  puzzle: string;
  facelets: number[];
  algorithm: string;
  id: number;
}

export interface ProgressMessage {
  type: "progress";
  id: number;
  frac: number;
  label: string;
}

export interface ResultMessage {
  type: "result";
  id: number;
  ok: boolean;
  moves?: string[];
  stats?: { nodes: number; timeMs: number };
  error?: string;
}

const readyPuzzles = new Set<string>();
const pendingTables = new Map<string, Promise<void>>();

async function ensureTables(puzzle: string): Promise<void> {
  if (readyPuzzles.has(puzzle)) return;
  const inflight = pendingTables.get(puzzle);
  if (inflight) return inflight;
  const p = (async () => {
    const key = puzzle === "3x3" ? "kociemba-v1" : "2x2-v1";
    const cached = await idbGet(key);
    if (cached) {
      try {
        const data = cached as unknown as Record<string, ArrayBuffer>;
        if (puzzle === "3x3") deserializeKociembaTables(data as never);
        else deserialize2x2Tables(data as never);
        readyPuzzles.add(puzzle);
        return;
      } catch {
        // fall through to rebuild
      }
    }
    postMessage({ type: "progress", id: -1, frac: 0, label: "Building solver tables (first run only)…" });
    if (puzzle === "3x3") {
      buildPruningTables((f, l) => postMessage({ type: "progress", id: -1, frac: f, label: l }));
      await idbPut(key, serializeKociembaTables());
    } else {
      build2x2DB(() => {});
      await idbPut(key, serialize2x2Tables());
    }
    readyPuzzles.add(puzzle);
  })();
  pendingTables.set(puzzle, p);
  try {
    await p;
  } finally {
    pendingTables.delete(puzzle);
  }
}

self.onmessage = async (e: MessageEvent<SolveRequest>) => {
  const req = e.data;
  if (req.type !== "solve") return;
  const id = req.id;
  try {
    const n = req.puzzle === "2x2" ? 2 : 3;
    const cs = faceletsToCubies(req.facelets, n);
    if (!cs) {
      postMessage({ type: "result", id, ok: false, error: "Could not read cube state." } satisfies ResultMessage);
      return;
    }
    postMessage({ type: "progress", id, frac: 0, label: "Preparing solver" } satisfies ProgressMessage);
    await ensureTables(req.puzzle);
    postMessage({ type: "progress", id, frac: 0.5, label: "Searching" } satisfies ProgressMessage);
    if (req.puzzle === "3x3") {
      const res = solveTwoPhase(cs, {
        timeLimitMs: req.algorithm === "twophase-short" ? 60000 : 20000,
        maxSolutions: req.algorithm === "twophase-short" ? 2000 : 400,
      });
      if (!res) {
        postMessage({ type: "result", id, ok: false, error: "Search failed to find a solution in time. Try the 'shorter, slower' algorithm." } satisfies ResultMessage);
        return;
      }
      postMessage({ type: "result", id, ok: true, moves: res.moves, stats: { nodes: res.stats.nodes, timeMs: res.stats.timeMs } } satisfies ResultMessage);
    } else if (req.puzzle === "2x2") {
      const res = solve2x2(cs, { timeLimitMs: 30000 });
      if (!res) {
        postMessage({ type: "result", id, ok: false, error: "Search failed." } satisfies ResultMessage);
        return;
      }
      postMessage({ type: "result", id, ok: true, moves: res.moves, stats: { nodes: res.nodes, timeMs: res.timeMs } } satisfies ResultMessage);
    } else {
      postMessage({ type: "result", id, ok: false, error: "No solver for this puzzle." } satisfies ResultMessage);
    }
  } catch (err) {
    postMessage({ type: "result", id, ok: false, error: String(err) } satisfies ResultMessage);
  }
};
