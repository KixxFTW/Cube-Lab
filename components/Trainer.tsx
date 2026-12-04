"use client";

import { useMemo, useRef, useState } from "react";
import PracticeCube from "./PracticeCube";
import { AppearanceControls } from "./AppearanceProvider";
import { CubeState, parseMove } from "@/lib/engine/cube";
import { TRAINER_CASES, CATEGORY_LABELS, TrainerCase, loadSrs, saveSrs, srsUpdate, SrsRecord } from "@/lib/trainer";

const BASIC3 = ["U", "U'", "U2", "D", "D'", "D2", "R", "R'", "R2", "L", "L'", "L2", "F", "F'", "F2", "B", "B'", "B2"];

function inverseFacelets(alg: string): number[] {
  const c = CubeState.solved(3);
  const moves = alg.split(/\s+/).map((t) => parseMove(3, t)).filter((m): m is NonNullable<typeof m> => m !== null);
  for (let i = moves.length - 1; i >= 0; i--) {
    const m = moves[i];
    c.applyMove({ ...m, angle: m.angle === 2 ? 2 : 4 - m.angle });
  }
  return c.toFacelets();
}

export default function Trainer() {
  const [srs, setSrs] = useState<Record<string, SrsRecord>>(() => loadSrs());
  const [selected, setSelected] = useState<TrainerCase | null>(null);
  const [showAlg, setShowAlg] = useState(false);
  const [startTime, setStartTime] = useState(0);
  const [lastResult, setLastResult] = useState<string>("");
  const [attempts, setAttempts] = useState(0);
  const bestRef = useRef<number>(Infinity);

  const groups = useMemo(() => {
    const order: TrainerCase["category"][] = ["pll", "oll", "f2l", "beginner"];
    return order
      .map((cat) => ({
        cat,
        items: TRAINER_CASES.filter((c) => c.category === cat).sort((a, b) => {
          const ra = srs[a.id];
          const rb = srs[b.id];
          return (ra ? ra.due : 0) - (rb ? rb.due : 0);
        }),
      }))
      .filter((g) => g.items.length > 0);
  }, [srs]);

  const pick = (c: TrainerCase) => {
    setSelected(c);
    setShowAlg(false);
    setStartTime(Date.now());
    setLastResult("");
    setAttempts(0);
    bestRef.current = Infinity;
  };

  const onSolved = (moves: number) => {
    const ms = Date.now() - startTime;
    const quality = ms < 10000 ? 5 : ms < 20000 ? 4 : ms < 40000 ? 3 : 2;
    const rec = srsUpdate(srs[selected!.id], quality);
    const next = { ...srs, [selected!.id]: rec };
    setSrs(next);
    saveSrs(next);
    bestRef.current = Math.min(bestRef.current, ms);
    setLastResult(`Solved in ${(ms / 1000).toFixed(1)}s with ${moves} moves.`);
    setAttempts((a) => a + 1);
  };

  const initial = selected ? inverseFacelets(selected.alg) : undefined;

  return (
    <main className="flex-1 p-4 max-w-5xl mx-auto w-full">
      <h2 className="text-xl font-bold mb-1">Trainer</h2>
      <p className="text-sm text-dim mb-4">
        CFOP algorithms grouped by method — PLL, 2-look OLL, and F2L. Perform the algorithm on the cube; it starts in the case's position.
      </p>
      <div className="flex flex-col lg:flex-row gap-4">
        <div className="lg:w-64">
          <div className="relative rounded-xl bg-gradient-to-r from-accent/60 via-accent2/50 to-accent/60 p-[1.5px] shadow-[0_8px_24px_-12px_rgba(99,102,241,0.5)]">
            <div className="relative rounded-[10px] bg-panel">
              <select
                value={selected?.id ?? ""}
                onChange={(e) => {
                  const c = TRAINER_CASES.find((x) => x.id === e.target.value);
                  if (c) pick(c);
                }}
                className="w-full appearance-none bg-transparent px-4 py-3 pr-10 text-[15px] font-medium text-text outline-none cursor-pointer touch-target"
              >
                <option value="" disabled>
                  Select an algorithm…
                </option>
                {groups.map((g) => (
                  <optgroup key={g.cat} label={CATEGORY_LABELS[g.cat]}>
                    {g.items.map((c) => {
                      const rec = srs[c.id];
                      const due = rec && rec.due > Date.now();
                      const suffix = rec
                        ? ` — ×${rec.reps}${due ? " (scheduled)" : ""}`
                        : " — new";
                      return (
                        <option key={c.id} value={c.id}>
                          {c.name}{suffix}
                        </option>
                      );
                    })}
                  </optgroup>
                ))}
              </select>
              <svg
                className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-accent"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </div>
          </div>
          {selected && (
            <p className="mt-2 text-xs text-dim px-1">
              {srs[selected.id]
                ? `Practiced ×${srs[selected.id].reps} · next review ${new Date(srs[selected.id].due).toLocaleDateString()}`
                : "Not practiced yet"}
            </p>
          )}
        </div>
        <div className="flex-1 flex flex-col items-center gap-3">
          {selected ? (
            <>
              <div className="bg-panel border border-edge rounded-xl p-4 w-full max-w-md">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="font-semibold">
                    {selected.name}{" "}
                    <span className="text-xs font-normal text-dim">{CATEGORY_LABELS[selected.category]}</span>
                  </h3>
                  <div className="flex gap-2">
                    <button onClick={() => setShowAlg((s) => !s)} className="touch-target px-3 rounded-md bg-panel2 border border-edge text-sm">
                      {showAlg ? "Hide alg" : "Show alg"}
                    </button>
                    <button onClick={() => pick(selected)} className="touch-target px-3 rounded-md bg-panel2 border border-edge text-sm">Restart</button>
                  </div>
                </div>
                {showAlg && <p className="font-mono text-sm text-accent mb-2">{selected.alg}</p>}
                <p className="text-sm text-dim">{selected.tip}</p>
                <p className="text-xs text-dim mt-2">Inspection timer: 15s · Attempt {attempts + 1}</p>
                <div className="flex items-center gap-x-4 gap-y-1.5 flex-wrap border-t border-edge/60 mt-3 pt-2 text-xs text-dim">
                  <AppearanceControls />
                </div>
              </div>
              <PracticeCube
                key={selected.id + attempts}
                n={3}
                initialFacelets={initial}
                allowedLabels={selected.moves ?? BASIC3}
                onSolved={onSolved}
              />
              {lastResult && <p className="text-sm text-good">{lastResult}</p>}
            </>
          ) : (
            <p className="text-dim">Pick a case on the left to start.</p>
          )}
        </div>
      </div>
    </main>
  );
}
