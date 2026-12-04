"use client";

import { FACES } from "@/lib/engine/faces";
import { resolveTileColor } from "@/lib/colors";

export function netCellSize(n: number): number {
  return Math.max(14, Math.min(34, 320 / (4 * n)));
}

export function faceOffset(face: number): { x: number; y: number } {
  switch (face) {
    case 0: return { x: 1, y: 0 };
    case 4: return { x: 0, y: 1 };
    case 1: return { x: 2, y: 1 };
    case 2: return { x: 1, y: 1 };
    case 5: return { x: 3, y: 1 };
    case 3: return { x: 1, y: 2 };
    default: return { x: 0, y: 0 };
  }
}

interface Props {
  n: number;
  facelets: number[];
  locked?: ReadonlySet<number>;
  onStickerTap?: (index: number) => void;
  highlight?: number[];
}

export default function NetView({ n, facelets, locked, onStickerTap, highlight }: Props) {
  const cell = netCellSize(n);
  const faces = [0, 4, 1, 2, 5, 3];
  return (
    <div className="inline-block select-none" style={{ touchAction: "manipulation" }}>
      <div
        className="grid gap-[2px] bg-edge/40 p-[2px] rounded-md"
        style={{ gridTemplateColumns: `repeat(${4 * n}, ${cell}px)`, gridAutoRows: `${cell}px` }}
      >
        {faces.map((f) => {
          const off = faceOffset(f);
          return (
            <div key={f} className="contents">
              {Array.from({ length: n * n }).map((_, i) => {
                const r = Math.floor(i / n);
                const c = i % n;
                const idx = f * n * n + i;
                const colorIdx = facelets[idx];
                const isLocked = locked?.has(idx) ?? false;
                const isHi = highlight?.includes(idx) ?? false;
                return (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`Face ${FACES[f].name} sticker ${i + 1}`}
                    onClick={() => onStickerTap?.(idx)}
                    className={`rounded-[2px] border border-black/30 ${isLocked ? "opacity-50" : "cursor-pointer active:scale-90"} ${isHi ? "ring-2 ring-accent" : ""}`}
                    style={{
                      gridColumn: `${off.x * n + c + 1} / span 1`,
                      gridRow: `${off.y * n + r + 1} / span 1`,
                      backgroundColor: resolveTileColor(colorIdx),
                    }}
                  />
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
