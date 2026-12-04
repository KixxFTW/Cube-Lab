"use client";

import { Move } from "@/lib/engine/cube";

interface Props {
  moves: Move[];
  onMove: (m: Move) => void;
  disabled?: boolean;
}

export default function MovePad({ moves, onMove, disabled }: Props) {
  const faces = ["U", "D", "R", "L", "F", "B"];
  const byFace = new Map<string, Move[]>();
  for (const m of moves) {
    const face = m.label.replace(/[^A-Z]/, "");
    if (!byFace.has(face)) byFace.set(face, []);
    byFace.get(face)!.push(m);
  }
  const ordered = [...byFace.entries()].sort(([a], [b]) => faces.indexOf(a) - faces.indexOf(b));
  return (
    <div className="flex flex-wrap gap-2 justify-center">
      {ordered.map(([face, ms]) => (
        <div key={face} className="flex flex-col items-center gap-1">
          <span className="text-xs text-dim">{face}</span>
          <div className="flex gap-2">
            {ms.map((m) => (
              <button
                key={m.label}
                type="button"
                disabled={disabled}
                onClick={() => onMove(m)}
                className="h-12 min-w-12 shrink-0 px-3 rounded-lg bg-panel2 border border-edge text-sm font-medium active:bg-accent/30 active:scale-95 disabled:opacity-40"
                aria-label={`Move ${m.label}`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
