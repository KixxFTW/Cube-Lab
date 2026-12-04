"use client";

import type { ProgressMessage, ResultMessage, SolveRequest } from "../workers/solver.worker";

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, { resolve: (r: ResultMessage) => void; onProgress?: (p: ProgressMessage) => void }>();

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker("/solver.worker.js", { type: "module" });
    worker.onmessage = (e: MessageEvent<ProgressMessage | ResultMessage>) => {
      const msg = e.data;
      if (msg.type === "result") {
        const p = pending.get(msg.id);
        if (p) {
          pending.delete(msg.id);
          p.resolve(msg);
        }
      } else if (msg.type === "progress") {
        if (msg.id === -1) return;
        const p = pending.get(msg.id);
        p?.onProgress?.(msg);
      }
    };
    worker.onerror = (e) => {
      for (const [, p] of pending) {
        p.resolve({ type: "result", id: -1, ok: false, error: String(e.message ?? "Worker error") });
      }
      pending.clear();
    };
  }
  return worker;
}

export function solveInWorker(
  puzzle: string,
  facelets: number[],
  algorithm: string,
  onProgress?: (p: ProgressMessage) => void,
): Promise<ResultMessage> {
  const w = getWorker();
  const id = nextId++;
  return new Promise((resolve) => {
    pending.set(id, { resolve, onProgress });
    const req: SolveRequest = { type: "solve", puzzle, facelets, algorithm, id };
    w.postMessage(req);
  });
}
