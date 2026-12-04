"use client";

import { useMemo, useState } from "react";
import PracticeCube from "./PracticeCube";
import { AppearanceControls } from "./AppearanceProvider";
import { CubeState, parseMove } from "@/lib/engine/cube";
import { BEGINNER_STEPS } from "@/lib/trainer";
import { CURRICULUM } from "@/lib/curriculum";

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

export default function Learn() {
  const [stepIdx, setStepIdx] = useState(0);
  const [mode, setMode] = useState<"watch" | "practice">("watch");
  const [view, setView] = useState<"steps" | "guide">("steps");
  const [done, setDone] = useState<Record<number, boolean>>({});
  const step = BEGINNER_STEPS[stepIdx];
  const algMoves = useMemo(() => step.moves.split(/\s+/), [step]);
  const practiceFacelets = useMemo(() => inverseFacelets(step.moves), [step]);

  return (
    <main className="flex-1 p-4 max-w-5xl mx-auto w-full">
      <h2 className="text-xl font-bold mb-1">Learn — Beginner Method</h2>
      <div className="flex items-center justify-between mb-4">
        <p className="text-sm text-dim">
          {view === "steps"
            ? "Step-by-step. Watch the algorithm play on the cube, then practice it yourself."
            : "The road from beginner to sub-10."}
        </p>
        <div className="flex gap-1 rounded-lg border border-edge bg-panel p-1">
          <button
            onClick={() => setView("steps")}
            className={`touch-target px-3 rounded-md text-sm font-medium ${view === "steps" ? "bg-panel2 text-text shadow-sm" : "text-dim hover:text-text"}`}
          >
            Steps
          </button>
          <button
            onClick={() => setView("guide")}
            className={`touch-target px-3 rounded-md text-sm font-medium ${view === "guide" ? "bg-panel2 text-text shadow-sm" : "text-dim hover:text-text"}`}
          >
            Guide
          </button>
        </div>
      </div>
      {view === "guide" ? (
        <div className="grid gap-4 md:grid-cols-2">
          {CURRICULUM.map((section) => (
            <section key={section.title} className="bg-panel border border-edge rounded-xl p-4">
              <h3 className="font-semibold mb-3">{section.title}</h3>
              <div className="flex flex-col gap-3">
                {section.topics.map((topic) => (
                  <div key={topic.title}>
                    <h4 className="text-sm font-medium text-text mb-1.5">{topic.title}</h4>
                    <ul className="flex flex-wrap gap-1.5">
                      {topic.items.map((item) => (
                        <li
                          key={item.name}
                          title={item.detail}
                          className="px-2.5 py-1 rounded-md bg-panel2 border border-edge text-xs text-dim"
                        >
                          {item.name}
                          {item.detail && <span className="text-accent ml-1 font-mono">{item.detail}</span>}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
      <div className="flex flex-col lg:flex-row gap-4">
        <div className="lg:w-72 flex flex-col gap-1">
          {BEGINNER_STEPS.map((s, i) => (
            <button
              key={s.title}
              onClick={() => { setStepIdx(i); setMode("watch"); }}
              className={`touch-target px-3 py-2 rounded-md text-left text-sm border ${i === stepIdx ? "bg-accent/20 border-accent" : "bg-panel border-edge"}`}
            >
              <span className="font-semibold">{i + 1}. {s.title}</span>
              {done[i] && <span className="text-good text-xs ml-2">✓</span>}
            </button>
          ))}
        </div>
        <div className="flex-1 flex flex-col items-center gap-3">
          <div className="bg-panel border border-edge rounded-xl p-4 w-full max-w-md">
            <h3 className="font-semibold">{step.title}</h3>
            <p className="font-mono text-sm text-accent my-2">{step.moves}</p>
            <p className="text-sm text-dim">{step.tip}</p>
            <div className="flex gap-2 mt-3">
              <button onClick={() => setMode("watch")} className={`touch-target px-4 rounded-md text-sm ${mode === "watch" ? "bg-accent/20 border border-accent" : "bg-panel2 border border-edge"}`}>Watch</button>
              <button onClick={() => setMode("practice")} className={`touch-target px-4 rounded-md text-sm ${mode === "practice" ? "bg-accent/20 border border-accent" : "bg-panel2 border border-edge"}`}>Practice</button>
            </div>
            <div className="flex items-center gap-x-4 gap-y-1.5 flex-wrap border-t border-edge/60 mt-3 pt-2 text-xs text-dim">
              <AppearanceControls />
            </div>
          </div>
          {mode === "watch" ? (
            <PracticeCube key={`w${stepIdx}`} n={3} autoPlay={algMoves} allowedLabels={BASIC3} />
          ) : (
            <PracticeCube
              key={`p${stepIdx}`}
              n={3}
              initialFacelets={practiceFacelets}
              allowedLabels={BASIC3}
              onSolved={() => setDone((d) => ({ ...d, [stepIdx]: true }))}
            />
          )}
        </div>
      </div>
      )}
    </main>
  );
}
