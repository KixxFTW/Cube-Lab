"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { CubeState, Move, parseMove, legalMovesFor } from "@/lib/engine/cube";
import NetView from "./NetView";
import MovePad from "./MovePad";
import { useAppearance } from "./AppearanceProvider";

import type { AnimState } from "@/lib/engine/anim";

const Cube3D = dynamic(() => import("./Cube3D"), { ssr: false });

interface Props {
  n?: number;
  initialFacelets?: number[];
  allowedLabels?: string[];
  onSolved?: (moves: number) => void;
  onGiveUp?: () => void;
  compact?: boolean;
  autoPlay?: string[];
}

export default function PracticeCube({ n = 3, initialFacelets, allowedLabels, onSolved, onGiveUp, compact, autoPlay }: Props) {
  const { cubeStyle, finish, brightness } = useAppearance();
  // Masked stickers (-1 / null) can't live in CubeState (Uint8); keep them out
  // of the engine state and re-apply them for rendering only.
  const maskedIndices = useMemo(() => {
    const s = new Set<number>();
    initialFacelets?.forEach((v, i) => {
      if (typeof v !== "number" || v < 0) s.add(i);
    });
    return s;
  }, [initialFacelets]);
  const engineFacelets = useMemo(
    () => initialFacelets?.map((v) => (typeof v === "number" && v >= 0 ? v : 0)),
    [initialFacelets],
  );
  const [cube, setCube] = useState<CubeState>(() =>
    engineFacelets ? CubeState.fromFacelets(n, engineFacelets) : CubeState.solved(n),
  );
  const [cubeVersion, setCubeVersion] = useState(0);
  const [view, setView] = useState<"3d" | "net">("3d");
  const [queue, setQueue] = useState<Move[]>([]);
  const animRef = useRef<AnimState>({ move: null, start: 0, dur: 320 });
  const apiRef = useRef<((axis: "x" | "y" | "z", quarterTurns: number) => void) | null>(null);
  const [playing, setPlaying] = useState(false);
  const [message, setMessage] = useState("");
  const rafRef = useRef(0);
  const queueRef = useRef(queue);
  queueRef.current = queue;
  const cubeRef = useRef(cube);
  cubeRef.current = cube;
  // Synchronously-updated facelets ref (mirrors the Solve tab's commitCube) so
  // sticker colors swap on the exact frame a turn commits, avoiding ghost colors.
  const applyMask = useCallback((f: number[]) => {
    if (maskedIndices.size === 0) return f;
    const out = [...f];
    for (const i of maskedIndices) out[i] = -1;
    return out;
  }, [maskedIndices]);
  const faceletsRef = useRef<number[]>(applyMask(cube.toFacelets()));
  const commitCube = useCallback((c: CubeState) => {
    cubeRef.current = c;
    faceletsRef.current = applyMask(c.toFacelets());
    setCube(c);
    setCubeVersion((v) => v + 1);
  }, [applyMask]);

  const moves = useMemo(() => {
    const labels = allowedLabels ?? legalMovesFor(n).map((m) => m.label);
    return labels.map((l) => parseMove(n, l)).filter(Boolean) as Move[];
  }, [n, allowedLabels]);

  const tick = useCallback(() => {
    const now = performance.now();
    const a = animRef.current;
    const q = queueRef.current;
    if (q.length === 0) { a.move = null; setPlaying(false); return; }
    if (!a.move) {
      a.move = q[0];
      a.start = now;
      a.dur = 320;
    }
    if ((now - a.start) / a.dur >= 1) {
      const c = cubeRef.current.clone();
      c.applyMove(q[0]);
      commitCube(c);
      setQueue((qq) => qq.slice(1));
      const rest = q.slice(1);
      if (rest.length > 0) {
        a.move = rest[0];
        a.start = now;
      } else {
        a.move = null;
      }
    }
    rafRef.current = requestAnimationFrame(tick);
  }, [commitCube]);

  useEffect(() => {
    if (playing) {
      rafRef.current = requestAnimationFrame(tick);
    }
    return () => cancelAnimationFrame(rafRef.current);
  }, [playing, tick]);

  const enqueue = useCallback((ms: Move[]) => {
    setQueue((q) => [...q, ...ms]);
    setPlaying(true);
  }, []);

  const doMove = useCallback((m: Move) => {
    const rot = /^([xyz])('2?)?$/i.exec(m.label);
    if (rot) {
      const axis = rot[1].toLowerCase() as "x" | "y" | "z";
      const quarterTurns = m.angle === 3 ? -1 : m.angle;
      apiRef.current?.(axis, quarterTurns);
      return;
    }
    enqueue([m]);
  }, [enqueue]);

  const check = useCallback(() => {
    if (cubeRef.current.isSolved()) {
      setMessage("Solved!");
      onSolved?.(cubeRef.current.history.length);
    } else {
      setMessage("Not solved yet — keep going or reset.");
    }
  }, [onSolved]);

  const reset = useCallback(() => {
    commitCube(engineFacelets ? CubeState.fromFacelets(n, engineFacelets) : CubeState.solved(n));
    setQueue([]);
    setPlaying(false);
    animRef.current.move = null;
    setMessage("");
  }, [n, engineFacelets, commitCube]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const face = e.key.toUpperCase();
      if (!/^[URFDLBMES]$/.test(face)) return;
      const label = e.shiftKey ? face + "'" : face;
      const m = moves.find((mm) => mm.label === label);
      if (m) { e.preventDefault(); doMove(m); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [moves, doMove]);

  const current = queue[0] ?? null;
  const displayFacelets = useMemo(() => applyMask(cube.toFacelets()), [cube, applyMask]);
const playedRef = useRef(false);
  useEffect(() => {
    if (autoPlay && !playedRef.current) {
      playedRef.current = true;
      const ms = autoPlay.map((l) => parseMove(n, l)).filter(Boolean) as Move[];
      if (ms.length) enqueue(ms);
    }
  }, [autoPlay, n, enqueue]);

  
  return (
    <div className={`flex flex-col items-center gap-2 ${compact ? "" : ""}`}>
      <div className="flex gap-1">
        <button onClick={() => setView("3d")} className={`touch-target px-3 rounded-md text-sm ${view === "3d" ? "bg-accent/20 text-accent" : "text-dim"}`}>3D</button>
        <button onClick={() => setView("net")} className={`touch-target px-3 rounded-md text-sm ${view === "net" ? "bg-accent/20 text-accent" : "text-dim"}`}>Net</button>
      </div>
      <div className="relative w-full max-w-[380px] aspect-square cube-stage rounded-2xl border border-edge/60 overflow-hidden shadow-[0_20px_50px_-20px_rgba(15,23,42,0.25)]">
        {view === "3d" ? (
          <Cube3D
            n={n}
            facelets={displayFacelets}
            faceletsRef={faceletsRef}
            stateVersion={cubeVersion}
            busy={queue.length > 0}
            style={cubeStyle}
            finish={finish}
            brightness={brightness}
            animRef={animRef}
            apiRef={apiRef}
            onFaceDrag={(m) => {
              const mv = moves.find((x) => x.label === m.label);
              if (mv) doMove(mv);
            }}
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center overflow-auto p-2">
            <NetView n={n} facelets={displayFacelets} />
          </div>
        )}
        {current && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 bg-white/90 backdrop-blur border border-edge rounded-lg px-3 py-1 text-sm font-mono text-text shadow-sm">
            {current.label}
          </div>
        )}
      </div>
      <MovePad moves={moves} onMove={doMove} />
      <div className="flex gap-2">
        <button onClick={check} className="touch-target px-4 rounded-lg bg-accent text-bg border border-transparent text-sm font-medium">Check</button>
        <button onClick={reset} className="touch-target px-4 rounded-lg bg-panel2 border border-edge text-sm">Reset</button>
        {onGiveUp && <button onClick={onGiveUp} className="touch-target px-4 rounded-lg bg-panel2 border border-edge text-sm">Give up</button>}
      </div>
      {message && <p className="text-sm text-accent">{message}</p>}
    </div>
  );
}
