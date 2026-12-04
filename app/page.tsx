"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { CubeState, Move, parseMove, legalMovesFor } from "@/lib/engine/cube";
import { validateCube } from "@/lib/engine/validate";
import { normalizeByCenters } from "@/lib/engine/normalize";
import { faceletsToCubies } from "@/lib/engine/cubie";
import { PUZZLES, puzzleById, ALGORITHMS } from "@/lib/puzzles";
import { solveInWorker } from "@/lib/solverClient";
import { isBluetoothSupported, connectCube, handleGanMoveEvent, SmartCube } from "@/lib/smartCube";
import type { GanCubeEvent } from "@/lib/smartCube";
import { ganFaceletsToArray } from "@/lib/ganFacelets";
import { Subscription } from "rxjs";
import { scramble } from "@/lib/engine/scramble";
import NetView from "@/components/NetView";
import MovePad from "@/components/MovePad";
import Trainer from "@/components/Trainer";
import Learn from "@/components/Learn";
import Scan from "@/components/Scan";
import { useAppearance, AppearanceControls } from "@/components/AppearanceProvider";
import type { ProgressMessage } from "@/workers/solver.worker";

import type { AnimState } from "@/lib/engine/anim";
import { claimAnimation, moveSegments } from "@/lib/dragMath";

const Cube3D = dynamic(() => import("../components/Cube3D"), { ssr: false });

const FACE_COLORS = ["#f5f5f5", "#c41e3a", "#0a7a3d", "#ffd21f", "#ff6a00", "#1c3fd6"];
const COLOR_NAMES = ["U", "R", "F", "D", "L", "B"];

function invertMoveLabel(label: string): string {
  if (label.endsWith("2")) return label;
  if (label.endsWith("'")) return label.slice(0, -1);
  return label + "'";
}

function lockedIndices(n: number): Set<number> {
  const s = new Set<number>();
  if (n === 3) {
    for (let f = 0; f < 6; f++) s.add(f * 9 + 4);
  } else if (n === 2) {
    s.add(3 * 4 + 1 * 2 + 0);
    s.add(4 * 4 + 1 * 2 + 0);
    s.add(5 * 4 + 1 * 2 + 1);
  }
  return s;
}

type Tab = "solve" | "train" | "learn";

function CubeMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden="true">
      <defs>
        <linearGradient id="cm-top" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#d7dee8" />
        </linearGradient>
        <linearGradient id="cm-right" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e3354f" /><stop offset="1" stopColor="#a0152c" />
        </linearGradient>
        <linearGradient id="cm-left" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#12a35a" /><stop offset="1" stopColor="#075c34" />
        </linearGradient>
      </defs>
      <g stroke="#0b0f14" strokeWidth="10" strokeLinejoin="round">
        <polygon points="256,72 428,182 256,292 84,182" fill="url(#cm-top)" />
        <polygon points="428,182 256,292 256,402 428,292" fill="url(#cm-right)" />
        <polygon points="84,182 256,292 256,402 84,292" fill="url(#cm-left)" />
      </g>
    </svg>
  );
}

function TabIcon({ name }: { name: Tab }) {
  const cls = "w-4 h-4";
  if (name === "solve") {
    return (
      <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" />
      </svg>
    );
  }
  if (name === "train") {
    return (
      <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  return (
    <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
    </svg>
  );
}

function SideCard({ title, delay, headerExtra, children }: { title: string; delay: string; headerExtra?: React.ReactNode; children: React.ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <div className="bg-panel border border-edge rounded-xl p-4 animate-fade-up" style={{ animationDelay: delay }}>
      <div className="flex items-center justify-between mb-1">
        <h2 className="font-semibold">{title}</h2>
        <div className="flex items-center gap-1">
          {headerExtra}
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-label={`${open ? "Collapse" : "Expand"} ${title}`}
            className="lg:hidden touch-target px-2 text-dim hover:text-text"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={`transition-transform ${open ? "" : "-rotate-90"}`}
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>
        </div>
      </div>
      {open && children}
    </div>
  );
}

export default function Home() {
  const [tab, setTab] = useState<Tab>("solve");
  const [menuOpen, setMenuOpen] = useState(false);
  const [puzzleId, setPuzzleId] = useState("3x3");
  const puzzle = puzzleById(puzzleId);
  const [cube, setCube] = useState<CubeState>(() => CubeState.solved(3));
  const [view, setView] = useState<"3d" | "net">("3d");
  const [paintMode, setPaintMode] = useState(false);
  const [paintColor, setPaintColor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [delayMs, setDelayMs] = useState(0);
  const [pauseHalves, setPauseHalves] = useState(false);
  const { cubeStyle, finish, brightness } = useAppearance();
  const [moveIndex, setMoveIndex] = useState(0);
  const [queue, setQueue] = useState<Array<{ move: Move; undoFix?: Move; animate?: boolean; id: number }>>([]);
  const [cubeVersion, setCubeVersion] = useState(0);
  const moveIdRef = useRef(0);
  const animatedIdsRef = useRef<Set<number>>(new Set());
  const animRef = useRef<AnimState>({ move: null, start: 0, dur: 320 });
  const [historyLen, setHistoryLen] = useState(0);
  const [algorithm, setAlgorithm] = useState("twophase");
  const [solving, setSolving] = useState(false);
  const [progress, setProgress] = useState<string>("");
  const [solveStats, setSolveStats] = useState<string>("");
  const [solution, setSolution] = useState<string[]>([]);
  const [scrambleMoves, setScrambleMoves] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [haptics, setHaptics] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [cubeStatus, setCubeStatus] = useState<"unsupported" | "disconnected" | "connecting" | "connected">("disconnected");
  const [battery, setBattery] = useState<number | null>(null);
  const [guidedIndex, setGuidedIndex] = useState(0);
  const [guidedHint, setGuidedHint] = useState<string | null>(null);
  const smartRef = useRef<SmartCube | null>(null);
  const smartSubRef = useRef<Subscription | null>(null);
  const lastSerialRef = useRef(-1);
  const rafRef = useRef<number>(0);
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const delayRef = useRef(delayMs);
  delayRef.current = delayMs;
  const pauseHalvesRef = useRef(pauseHalves);
  pauseHalvesRef.current = pauseHalves;
  const halfHoldRef = useRef<{ until: number } | null>(null);
  const halfDoneRef = useRef(false);
  const queueRef = useRef(queue);
  queueRef.current = queue;
  const cubeRef = useRef(cube);
  cubeRef.current = cube;
  const faceletsRef = useRef<number[]>(cube.toFacelets());
  const commitCube = useCallback((c: CubeState) => {
    cubeRef.current = c;
    faceletsRef.current = c.toFacelets();
    setCube(c);
    setCubeVersion((v) => v + 1);
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("cubeLab.playback");
      if (raw) {
        const s = JSON.parse(raw);
        if (typeof s.speed === "number") setSpeed(s.speed);
        if (typeof s.delayMs === "number") setDelayMs(s.delayMs);
        if (typeof s.pauseHalves === "boolean") setPauseHalves(s.pauseHalves);
      }
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("cubeLab.playback", JSON.stringify({ speed, delayMs, pauseHalves }));
    } catch { /* ignore */ }
  }, [speed, delayMs, pauseHalves]);

  const locked = useMemo(() => lockedIndices(puzzle.n), [puzzle.n]);
  const moveSet = useMemo(() => {
    if (puzzle.moves.length > 0) return puzzle.moves;
    return legalMovesFor(puzzle.n).map((m) => m.label);
  }, [puzzle]);
  const moveObjects = useMemo(() => moveSet.map((l) => parseMove(puzzle.n, l)).filter(Boolean) as Move[], [moveSet, puzzle.n]);

  const tick = useCallback(() => {
    const now = performance.now();
    const a = animRef.current;
    const q = queueRef.current;
    const applyQueued = (item: (typeof q)[number]) => {
      const c = cubeRef.current.clone();
      c.applyMove(item.move);
      if (item.undoFix) {
        c.history.pop();
        c.history.pop();
        c.future.push(item.undoFix);
      }
      commitCube(c);
      const rest = queueRef.current.slice(1);
      queueRef.current = rest;
      setQueue(rest);
      setHistoryLen(c.history.length);
      setMoveIndex((i) => i + 1);
      if (haptics) {
        if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate(8);
        void import("@capacitor/haptics")
          .then(({ Haptics, ImpactStyle }) => Haptics.impact({ style: ImpactStyle.Light }))
          .catch(() => {});
      }
    };
    if (q.length === 0) {
      a.move = null;
      setPlaying(false);
      return;
    }
    if (!a.move) {
      if (a.pauseUntil && now < a.pauseUntil) {
        rafRef.current = requestAnimationFrame(tick);
        return;
      }
      a.pauseUntil = 0;
      const item = q[0];
      const canAnimate = item.animate !== false && claimAnimation(animatedIdsRef.current, item.id);
      if (!canAnimate) {
        applyQueued(item);
        rafRef.current = requestAnimationFrame(tick);
        return;
      }
      a.move = item.move;
      a.start = now;
      a.dur = (280 * moveSegments(item.move.angle)) / speedRef.current;
      halfDoneRef.current = false;
      halfHoldRef.current = null;
    }
    const t = (now - a.start) / a.dur;
    if (a.move?.angle === 2 && pauseHalvesRef.current && !halfDoneRef.current && t >= 0.5) {
      const pause = Math.min(delayRef.current, 300);
      if (pause > 0) {
        halfDoneRef.current = true;
        halfHoldRef.current = { until: now + pause };
      }
    }
    if (halfHoldRef.current) {
      const h = halfHoldRef.current;
      if (now < h.until) {
        a.start = now - 0.5 * a.dur;
        rafRef.current = requestAnimationFrame(tick);
        return;
      }
      halfHoldRef.current = null;
    }
    if (t >= 1) {
      const item = q[0];
      applyQueued(item);
      const rest = q.slice(1);
      if (rest.length > 0) {
        a.move = null;
        a.pauseUntil = delayRef.current > 0 ? now + delayRef.current : 0;
      } else {
        a.move = null;
        a.pauseUntil = 0;
        setPlaying(false);
      }
    }
    rafRef.current = requestAnimationFrame(tick);
  }, [haptics, commitCube]);

  useEffect(() => {
    if (playing) {
      rafRef.current = requestAnimationFrame(tick);
    }
    return () => cancelAnimationFrame(rafRef.current);
  }, [playing, tick]);

  const enqueue = useCallback((moves: Move[], undoOf?: Move, animate = true) => {
    const items = moves.map((m, i) => ({
      move: m,
      undoFix: undoOf && i === moves.length - 1 ? undoOf : undefined,
      animate,
      id: ++moveIdRef.current,
    }));
    setQueue((q) => [...q, ...items]);
    setMoveIndex(0);
    setPlaying(true);
  }, []);

  const doMove = useCallback((m: Move, animate = true) => {
    enqueue([m], undefined, animate);
  }, [enqueue]);

  const doScramble = useCallback(() => {
    try {
      const moves = scramble(puzzle, 20);
      if (puzzle.n <= 3) {
        const bad = moves.find((m) => !/^[UDLRFB](?:'|2)?$/.test(m.label));
        if (bad) throw new Error(`Illegal scramble move ${bad.label}`);
      }
      const c = CubeState.solved(puzzle.n);
      c.applySequence(moves);
      commitCube(c);
      setQueue([]);
      queueRef.current = [];
      setMoveIndex(0);
      setPlaying(false);
      animRef.current.move = null;
      animRef.current.pauseUntil = 0;
      setHistoryLen(c.history.length);
      setErrors([]);
      setSolution([]);
      setScrambleMoves(moves.map((m) => m.label));
    } catch (err) {
      setErrors([err instanceof Error ? err.message : String(err)]);
    }
  }, [puzzle, commitCube]);

  const reset = useCallback(() => {
    commitCube(CubeState.solved(puzzle.n));
    setQueue([]);
    setMoveIndex(0);
    setPlaying(false);
    animRef.current.move = null;
    animRef.current.pauseUntil = 0;
    setHistoryLen(0);
    setErrors([]);
    setSolveStats("");
    setSolution([]);
    setScrambleMoves([]);
  }, [puzzle.n, commitCube]);

  useEffect(() => {
    reset();
  }, [puzzle.id, reset]);

  useEffect(() => {
    void (async () => {
      try {
        const { StatusBar, Style } = await import("@capacitor/status-bar");
        await StatusBar.setStyle({ style: Style.Dark });
        await StatusBar.setBackgroundColor({ color: "#0a0a0c" });
      } catch {}
    })();
  }, []);

  useEffect(() => {
    let sub: { remove: () => void } | undefined;
    let cancelled = false;
    void (async () => {
      try {
        const { App } = await import("@capacitor/app");
        const s = await App.addListener("backButton", () => {
          if (scanning) setScanning(false);
          else if (tab !== "solve") setTab("solve");
          else if (menuOpen) setMenuOpen(false);
          else void App.minimizeApp();
        });
        if (cancelled) s.remove();
        else sub = s;
      } catch {}
    })();
    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [scanning, tab, menuOpen]);

  const undo = useCallback(() => {
    const c = cubeRef.current.clone();
    const m = c.history[c.history.length - 1];
    if (!m) return;
    const inv: Move = { ...m, angle: m.angle === 2 ? 2 : 4 - m.angle };
    enqueue([inv], m);
  }, [enqueue]);

  const nextMove = useCallback(() => {
    const q = queueRef.current;
    if (q.length === 0) return;
    const item = q[0];
    const c = cubeRef.current.clone();
    c.applyMove(item.move);
    if (item.undoFix) {
      c.history.pop();
      c.history.pop();
      c.future.push(item.undoFix);
    }
    commitCube(c);
    setMoveIndex((i) => i + 1);
    const rest = q.slice(1);
    queueRef.current = rest;
    setQueue(rest);
    setHistoryLen(c.history.length);
    const a = animRef.current;
    a.pauseUntil = 0;
    if (rest.length > 0 && playing) {
      a.move = rest[0].move;
      a.start = performance.now();
      a.dur = (280 * moveSegments(rest[0].move.angle)) / speedRef.current;
      halfDoneRef.current = false;
      halfHoldRef.current = null;
    } else {
      a.move = null;
      if (rest.length === 0) setPlaying(false);
    }
  }, [playing, commitCube]);

  const solve = useCallback(async (faceletsOverride?: number[]) => {
    const raw = faceletsOverride ?? cubeRef.current.toFacelets();
    const norm = normalizeByCenters(puzzle.n, raw);
    if (!norm.facelets) {
      setErrors([norm.error ?? "Centers must be six different colors."]);
      return;
    }
    const facelets = norm.facelets;
    const val = validateCube(facelets, puzzle.n);
    if (!val.ok) {
      setErrors(val.errors);
      return;
    }
    setErrors([]);
    setSolving(true);
    setSolveStats("");
    setSolution([]);
    setProgress("Starting solver…");
    const cs = faceletsToCubies(facelets, puzzle.n === 2 ? 2 : 3);
    if (!cs) {
      setErrors(["Could not read the cube state."]);
      setSolving(false);
      return;
    }
    const res = await solveInWorker(puzzle.id, facelets, algorithm, (p: ProgressMessage) => {
      setProgress(p.label);
    });
    setSolving(false);
    setProgress("");
    if (!res.ok || !res.moves) {
      setErrors([res.error ?? "Solver failed."]);
      return;
    }
    const moves = res.moves.map((l) => parseMove(puzzle.n, l)).filter(Boolean) as Move[];
    setSolution(res.moves);
    setSolveStats(`${res.moves.length} moves · ${res.stats?.nodes.toLocaleString() ?? "?"} nodes · ${((res.stats?.timeMs ?? 0) / 1000).toFixed(2)}s`);
    setGuidedIndex(0);
    setGuidedHint(null);
    enqueue(moves);
  }, [puzzle, algorithm, enqueue]);

  const connectSmartCube = useCallback(async () => {
    if (puzzle.id !== "3x3" || !isBluetoothSupported()) return;
    setCubeStatus("connecting");
    try {
      const cube = await connectCube();
      smartRef.current = cube;
      smartSubRef.current?.unsubscribe();
      smartSubRef.current = cube.events$.subscribe((ev: GanCubeEvent) => {
        if (ev.type === "FACELETS") {
          lastSerialRef.current = ev.serial;
          const arr = ganFaceletsToArray(ev.facelets);
          if (!arr) {
            setErrors(["Cube sent an unreadable facelet state."]);
            return;
          }
          const val = validateCube(arr, 3);
          if (!val.ok) {
            setErrors(val.errors);
            return;
          }
          const c = CubeState.fromFacelets(3, arr);
          commitCube(c);
          setQueue([]);
          queueRef.current = [];
          setMoveIndex(0);
          setPlaying(false);
          animRef.current.move = null;
          animRef.current.pauseUntil = 0;
          setHistoryLen(0);
          setErrors([]);
          setSolution([]);
          setScrambleMoves([]);
          setGuidedIndex(0);
          setGuidedHint(null);
        } else if (ev.type === "MOVE") {
          const { move } = handleGanMoveEvent(ev, lastSerialRef.current, 3);
          lastSerialRef.current = ev.serial;
          if (move) {
            const expected = solutionRef.current[guidedIndexRef.current];
            if (expected !== undefined) {
              if (ev.move === expected) {
                setGuidedIndex((i) => i + 1);
                setGuidedHint(null);
              } else {
                setGuidedHint(invertMoveLabel(ev.move));
              }
            }
            doMove(move);
          }
        } else if (ev.type === "BATTERY") {
          setBattery(ev.batteryLevel);
        } else if (ev.type === "DISCONNECT") {
          setCubeStatus("disconnected");
          smartRef.current = null;
        }
      });
      setCubeStatus("connected");
      void cube.requestFacelets().catch(() => {});
      void cube.requestBattery().catch(() => {});
    } catch {
      setCubeStatus("disconnected");
    }
  }, [puzzle.id, commitCube, doMove]);

  const solutionRef = useRef(solution);
  solutionRef.current = solution;
  const guidedIndexRef = useRef(guidedIndex);
  guidedIndexRef.current = guidedIndex;

  const syncFromCube = useCallback(() => {
    void smartRef.current?.requestFacelets().catch(() => {});
  }, []);

  const markSolved = useCallback(() => {
    reset();
    void smartRef.current?.requestReset().catch(() => {});
    setGuidedIndex(0);
    setGuidedHint(null);
  }, [reset]);

  useEffect(() => {
    if (!isBluetoothSupported()) setCubeStatus("unsupported");
  }, []);

  useEffect(() => () => {
    smartSubRef.current?.unsubscribe();
    smartSubRef.current = null;
  }, []);

  const onScanResult = useCallback((facelets: number[]) => {
    const c = CubeState.fromFacelets(puzzle.n, facelets);
    commitCube(c);
    setQueue([]);
    setMoveIndex(0);
    setPlaying(false);
    animRef.current.move = null;
    animRef.current.pauseUntil = 0;
    setHistoryLen(0);
    setScanning(false);
    setSolution([]);
    setScrambleMoves([]);
    const val = validateCube(facelets, puzzle.n);
    if (!val.ok) {
      setErrors(val.errors);
      return;
    }
    setErrors([]);
    void solve(facelets);
  }, [puzzle, solve, commitCube]);

  const paintSticker = useCallback((index: number) => {
    if (!paintMode) return;
    if (locked.has(index)) return;
    const c = cubeRef.current.clone();
    c.stickers[index] = paintColor;
    commitCube(c);
  }, [paintMode, paintColor, locked, commitCube]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const k = e.key.toLowerCase();
      if (k === " ") { e.preventDefault(); setPlaying((p) => { if (p) animRef.current.pauseUntil = 0; return !p; }); return; }
      if (k === "z" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); undo(); return; }
      const face = k.toUpperCase();
      const m = moveObjects.find((mm) => mm.label === face || mm.label === face + "'");
      if (m && /^[URFDLB]$/.test(face)) {
        e.preventDefault();
        const target = e.shiftKey ? face + "'" : face;
        const mv = moveObjects.find((mm) => mm.label === target) ?? m;
        doMove(mv);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [moveObjects, doMove, undo]);

  const currentMove = queue[0]?.move ?? null;
  const liveValidation = useMemo(() => {
    const norm = normalizeByCenters(puzzle.n, cube.toFacelets());
    if (!norm.facelets) return { ok: false, errors: [norm.error ?? "Invalid centers."] };
    return validateCube(norm.facelets, puzzle.n);
  }, [cube, puzzle.n]);
  const liveErrors = liveValidation.ok ? [] : liveValidation.errors;
  const inverseScramble = useMemo(() => {
    const inv = (l: string) => (l.endsWith("'") ? l.slice(0, -1) : l.endsWith("2") ? l : l + "'");
    return [...scrambleMoves].reverse().map(inv);
  }, [scrambleMoves]);
  const canSolve = puzzle.kind !== "play" && (puzzle.id === "2x2" || puzzle.id === "3x3");
  const algorithms = ALGORITHMS.filter((a) => a.puzzles.includes(puzzle.id));

  return (
    <div className="min-h-dvh flex flex-col safe-top safe-bottom">
      <header className="flex items-center justify-between px-4 py-3 border-b border-edge bg-bg/70 backdrop-blur sticky top-0 z-10">
        <div className="flex items-center gap-2.5">
          <CubeMark />
          <h1 className="text-[15px] font-semibold tracking-tight">
            Cube Lab
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <nav className="flex gap-1 rounded-lg border border-edge bg-panel p-1">
            {(["solve", "train", "learn"] as Tab[]).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`touch-target px-3 sm:px-4 rounded-md text-sm font-medium capitalize flex items-center gap-1.5 ${tab === t ? "bg-panel2 text-text shadow-sm" : "text-dim hover:text-text"}`}
              >
                <TabIcon name={t} />
                <span className="hidden sm:inline">{t}</span>
              </button>
            ))}
          </nav>
          <div className="relative shrink-0">
            <button
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Menu"
              className="touch-target w-11 h-11 rounded-lg border border-edge bg-panel flex items-center justify-center text-text hover:border-accent/50"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                {menuOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
              </svg>
            </button>
            {menuOpen && (
              <>
                <div className="fixed inset-0 z-20" onClick={() => setMenuOpen(false)} />
                <div className="absolute right-0 top-12 z-30 w-72 rounded-xl border border-edge bg-panel shadow-2xl p-4 animate-fade-up">
                  <div className="flex items-center gap-2.5 mb-3">
                    <CubeMark />
                    <div>
                      <div className="text-sm font-semibold">Cube Lab</div>
                      <div className="text-xs text-dim">v1.0 · Offline PWA</div>
                    </div>
                  </div>
                  <p className="text-sm text-dim leading-relaxed mb-3">
                    A twisty-puzzle solver and trainer that runs entirely on your device —
                    no accounts, no uploads, no internet required.
                  </p>
                  <div className="text-xs text-dim space-y-1 mb-3">
                    <div>• Kociemba two-phase solver</div>
                    <div>• 3D cube with drag-to-turn</div>
                    <div>• CFOP algorithm trainer (PLL / OLL / F2L)</div>
                    <div>• Camera cube scanner</div>
                  </div>
                  <div className="border-t border-edge pt-3">
                    <div className="text-xs font-semibold text-text mb-1">About the developer</div>
                    <p className="text-xs text-dim leading-relaxed">
                      Cube Lab is developed by Mark Jethro Valdez —
                      built with Next.js, React Three Fiber, and a custom
                      Rubik's cube engine.
                    </p>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      {tab === "solve" && (
        <main className="flex-1 flex flex-col lg:flex-row gap-4 p-4 max-w-6xl mx-auto w-full animate-fade-in">
          <section className="flex-1 flex flex-col items-center gap-3 min-w-0">
            <div className="w-full flex items-center justify-between gap-2 flex-wrap">
                <div className="relative rounded-xl bg-gradient-to-r from-accent/60 via-accent2/50 to-accent/60 p-[1.5px] shadow-[0_8px_24px_-12px_rgba(99,102,241,0.5)]">
                  <div className="relative rounded-[10px] bg-panel">
                    <select
                      value={puzzleId}
                      onChange={(e) => setPuzzleId(e.target.value)}
                      className="appearance-none bg-transparent pl-4 pr-10 py-2.5 text-[15px] font-semibold text-text outline-none cursor-pointer touch-target"
                      aria-label="Puzzle"
                      data-testid="puzzle-select"
                    >
                      {PUZZLES.map((p) => (
                        <option key={p.id} value={p.id} disabled={p.available === false}>
                          {p.name} — {p.kindLabel}{p.available === false ? " (soon)" : ""}
                        </option>
                      ))}
                    </select>
                    <svg
                      className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-accent"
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
              <div className="flex gap-1" role="group" aria-label="Cube view">
                <button onClick={() => setView("3d")} aria-pressed={view === "3d"} className={`touch-target px-3 rounded-md text-sm ${view === "3d" ? "bg-accent/20 text-accent" : "text-dim"}`}>3D</button>
                <button onClick={() => setView("net")} aria-pressed={view === "net"} className={`touch-target px-3 rounded-md text-sm ${view === "net" ? "bg-accent/20 text-accent" : "text-dim"}`}>Net</button>
              </div>
            </div>

            <div className="relative w-full max-w-[520px] aspect-square cube-stage rounded-2xl border border-edge/60 overflow-hidden shadow-[0_20px_50px_-20px_rgba(15,23,42,0.25)] animate-fade-up" style={{ animationDelay: "60ms" }}>
              {view === "3d" ? (
                <Cube3D
                  n={puzzle.n}
                  facelets={cube.toFacelets()}
                  faceletsRef={faceletsRef}
                  stateVersion={cubeVersion}
                  busy={queue.length > 0}
                  animRef={animRef}
                  onStickerTap={paintSticker}
                  onFaceDrag={paintMode ? undefined : (m, opts) => {
                    const mv = moveObjects.find((x) => x.label === m.label);
                    if (mv) doMove(mv, opts?.animate ?? true);
                  }}
                  style={cubeStyle}
                  finish={finish}
                  brightness={brightness}
                />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center overflow-auto p-2">
                  <NetView n={puzzle.n} facelets={cube.toFacelets()} locked={locked} onStickerTap={paintSticker} />
                </div>
              )}
              {currentMove && (
                <div className="absolute top-3 left-1/2 -translate-x-1/2 bg-white/90 backdrop-blur border border-edge rounded-lg px-3 py-1 text-sm font-mono text-text shadow-sm">
                  {currentMove.label}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap justify-center">
              <button type="button" onClick={doScramble} data-testid="scramble" className="touch-target px-4 rounded-lg bg-text text-bg text-sm font-medium hover:bg-white/90">Scramble (20)</button>
              <button onClick={undo} className="touch-target px-4 rounded-lg bg-panel2 border border-edge text-sm" disabled={historyLen === 0 && queue.length === 0}>Undo</button>
              <button onClick={reset} className="touch-target px-4 rounded-lg bg-panel2 border border-edge text-sm">Reset</button>
              <button onClick={() => setPaintMode((p) => !p)} aria-pressed={paintMode} className={`touch-target px-4 rounded-lg border text-sm ${paintMode ? "bg-accent/20 border-accent text-accent" : "bg-panel2 border-edge"}`}>
                Paint
              </button>
            </div>

            {paintMode && (
              <div className="flex gap-2 items-center">
                {FACE_COLORS.map((c, i) => (
                  <button
                    key={i}
                    onClick={() => setPaintColor(i)}
                    className={`w-10 h-10 rounded-md border-2 ${paintColor === i ? "border-white" : "border-transparent"}`}
                    style={{ backgroundColor: c }}
                    aria-label={`Paint ${COLOR_NAMES[i]}`}
                  />
                ))}
              </div>
            )}

            <MovePad moves={moveObjects} onMove={doMove} disabled={solving} />

            <div className="rounded-xl border border-edge bg-panel/80 backdrop-blur p-2 flex flex-col gap-2 sticky bottom-0 z-20 -mx-4 px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:static lg:mx-0 lg:p-2">
              <div className="flex items-center gap-2">
                <button onClick={() => setPlaying((p) => { if (p) animRef.current.pauseUntil = 0; return !p; })} disabled={queue.length === 0} className="touch-target px-4 rounded-lg bg-accent/20 border border-accent text-sm font-medium disabled:opacity-40">
                  {playing ? "Pause" : "Play"}
                </button>
                <button type="button" onClick={nextMove} data-testid="next" className="touch-target px-3 rounded-md bg-panel2 border border-edge text-sm" disabled={queue.length === 0}>Next</button>
                <span className="ml-auto text-xs text-dim">
                  {queue.length > 0 && <>Move {moveIndex + 1}/{moveIndex + queue.length} · </>}
                  {queue.length} queued
                </span>
              </div>
              <div className="flex items-center gap-x-4 gap-y-1.5 flex-wrap border-t border-edge/60 pt-2 text-xs text-dim">
                <label className="flex items-center gap-1.5">
                  Speed
                  <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} aria-label="Playback speed" className="bg-panel border border-edge rounded px-1.5 py-1 text-xs">
                    {[0.1, 0.25, 0.5, 1, 2, 4].map((s) => <option key={s} value={s}>{s}x</option>)}
                  </select>
                </label>
                <label className="flex items-center gap-1.5">
                  Delay
                  <input type="range" min={0} max={3000} step={100} value={delayMs} onChange={(e) => setDelayMs(Number(e.target.value))} aria-label="Delay between moves" className="w-24 accent-accent" />
                  <span className="w-9 text-right tabular-nums">{delayMs}ms</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={pauseHalves} onChange={(e) => setPauseHalves(e.target.checked)} className="accent-accent" /> Pause between quarters
                </label>
                <AppearanceControls />
                <label className="flex items-center gap-1.5 cursor-pointer ml-auto">
                  <input type="checkbox" checked={haptics} onChange={(e) => setHaptics(e.target.checked)} className="accent-accent" /> Haptics
                </label>
              </div>
            </div>
            <div className="sr-only" aria-live="polite">
              {currentMove ? `Playing move ${currentMove.label}` : ""}
              {queue.length > 0 ? `, ${queue.length} move${queue.length === 1 ? "" : "s"} queued` : ""}
            </div>
          </section>

          <aside className="w-full lg:w-80 flex flex-col gap-3">
            <SideCard title="Solve" delay="120ms">
              <p className="text-xs text-dim mb-3">{puzzle.description}</p>
              {puzzle.id === "3x3" && (
                <button
                  onClick={() => setScanning(true)}
                  className="w-full touch-target rounded-lg bg-panel2 border border-edge font-medium hover:bg-panel2/80 mb-2"
                >
                  Scan cube
                </button>
              )}
              {puzzle.id === "3x3" && (
                <div className="mb-3 rounded-lg border border-edge bg-panel2/50 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium">Smart cube</span>
                    <span className="text-xs text-dim">
                      {cubeStatus === "unsupported" && "Use Chrome on desktop or Android"}
                      {cubeStatus === "connecting" && "Connecting…"}
                      {cubeStatus === "connected" && `Connected${battery !== null ? ` · ${battery}%` : ""}`}
                      {cubeStatus === "disconnected" && "Disconnected"}
                    </span>
                  </div>
                  {cubeStatus === "unsupported" ? null : cubeStatus === "connected" ? (
                    <div className="mt-2 flex flex-col gap-1.5">
                      <div className="flex gap-1.5">
                        <button onClick={syncFromCube} className="touch-target flex-1 rounded-md bg-panel border border-edge text-xs">Sync from cube</button>
                        <button onClick={markSolved} className="touch-target flex-1 rounded-md bg-panel border border-edge text-xs">Mark solved</button>
                      </div>
                      <p className="text-[11px] text-dim">Hold white on top, green in front. This cube has no gyroscope.</p>
                      {guidedIndex < solution.length && solution.length > 0 && (
                        <p className="text-[11px] text-accent">Next: {solution[guidedIndex]}{guidedHint ? ` · undo with ${guidedHint}` : ""}</p>
                      )}
                    </div>
                  ) : (
                    <>
                      <button
                        onClick={connectSmartCube}
                        disabled={cubeStatus === "connecting"}
                        className="mt-2 w-full touch-target rounded-md bg-panel border border-edge text-xs font-medium disabled:opacity-50"
                      >
                        {cubeStatus === "connecting" ? "Connecting…" : cubeStatus === "disconnected" ? "Connect cube" : "Reconnect"}
                      </button>
                      <p className="mt-1.5 text-[11px] text-dim">Hold white on top, green in front. This cube has no gyroscope.</p>
                    </>
                  )}
                </div>
              )}
              {canSolve ? (
                <>
                  <label className="text-xs text-dim block mb-1">Algorithm</label>
                  <select value={algorithm} onChange={(e) => setAlgorithm(e.target.value)} className="w-full bg-panel2 border border-edge rounded-md px-2 py-2 text-sm mb-3">
                    {algorithms.map((a) => (
                      <option key={a.id} value={a.id}>{a.name}</option>
                    ))}
                  </select>
                  <p className="text-xs text-dim mb-3">{algorithms.find((a) => a.id === algorithm)?.description}</p>
                  <button
                    onClick={() => solve()}
                    disabled={solving || liveErrors.length > 0}
                    className="w-full touch-target rounded-lg bg-accent text-bg border border-transparent font-medium hover:bg-accent/90 disabled:opacity-50"
                  >
                    {solving ? "Solving…" : "Solve"}
                  </button>
                  {progress && <p className="text-xs text-accent mt-2">{progress}</p>}
                  {solveStats && <p className="text-xs text-good mt-1">{solveStats}</p>}
                </>
              ) : (
                <p className="text-sm text-dim">This puzzle has no solver yet. You can still play, scramble, and paint.</p>
              )}
              {(liveErrors.length > 0 || errors.length > 0) && (
                <ul className="mt-3 text-sm text-bad space-y-1" role="alert">
                  {[...new Set([...liveErrors, ...errors])].map((e, i) => <li key={i}>• {e}</li>)}
                </ul>
              )}
            </SideCard>

            {scrambleMoves.length > 0 && (
              <SideCard
                title="Scramble"
                delay="135ms"
                headerExtra={
                  <button
                    onClick={() => {
                      void navigator.clipboard?.writeText(inverseScramble.join(" "));
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                    }}
                    className="touch-target px-3 rounded-md bg-panel2 border border-edge text-xs font-medium"
                  >
                    {copied ? "Copied!" : "Copy solve"}
                  </button>
                }
              >
                <div className="text-xs text-dim mb-1">Applied:</div>
                <div data-testid="scramble-moves" className="text-sm font-mono text-dim break-all leading-relaxed mb-2">
                  {scrambleMoves.join(" ")}
                </div>
                <div className="text-xs text-dim mb-1">To solve (inverse):</div>
                <div className="text-sm font-mono text-accent break-all leading-relaxed">
                  {inverseScramble.join(" ")}
                </div>
                <button
                  onClick={() => {
                    const ms = inverseScramble
                      .map((l) => moveObjects.find((m) => m.label === l))
                      .filter((m): m is Move => !!m);
                    if (ms.length) enqueue(ms);
                  }}
                  className="touch-target mt-2 px-3 rounded-lg bg-panel2 border border-edge text-xs font-medium"
                >
                  Play solve on cube
                </button>
              </SideCard>
            )}

            {solution.length > 0 && (
              <SideCard
                title="Solution"
                delay="150ms"
                headerExtra={
                  <button
                    onClick={() => {
                      void navigator.clipboard?.writeText(solution.join(" "));
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                    }}
                    className="touch-target px-3 rounded-md bg-panel2 border border-edge text-xs font-medium"
                  >
                    {copied ? "Copied!" : "Copy"}
                  </button>
                }
              >
                <div data-testid="solution-moves" className="text-sm font-mono text-accent break-all leading-relaxed">
                  {solution.join(" ")}
                </div>
              </SideCard>
            )}

            <SideCard title="Move history" delay="180ms">
              <div data-testid="move-history" className="text-sm font-mono text-dim break-all min-h-[2rem]">
                {cube.history.map((m) => m.label).join(" ") || "—"}
              </div>
            </SideCard>
          </aside>
        </main>
      )}

      {scanning && (
        <div className="fixed inset-0 z-50 bg-bg overflow-auto">
          <Scan n={puzzle.n} onResult={onScanResult} onCancel={() => setScanning(false)} />
        </div>
      )}

      {tab === "train" && <Trainer />}

      {tab === "learn" && <Learn />}
    </div>
  );
}
