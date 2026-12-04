"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import NetView from "./NetView";
import { rgbToLab, medianRgb, medianLab, assignFaceColors, Lab } from "@/lib/scan";
import { FACES } from "@/lib/engine/faces";

const FACE_ORDER = [0, 1, 2, 3, 4, 5];
const FACE_NAMES = ["U", "R", "F", "D", "L", "B"];
const FACE_COLORS = FACES.map((f) => f.color);

interface FaceCapture {
  cells: Array<[number, number, number]>;
}

interface Props {
  n?: number;
  onResult: (facelets: number[]) => void;
  onCancel: () => void;
}

export default function Scan({ n = 3, onResult, onCancel }: Props) {
  const [step, setStep] = useState<"camera" | "review">("camera");
  const [faceIdx, setFaceIdx] = useState(0);
  const [captures, setCaptures] = useState<Record<number, FaceCapture>>({});
  const [cameraError, setCameraError] = useState("");
  const [autoCapture, setAutoCapture] = useState(true);
  const [result, setResult] = useState<{ facelets: number[]; confidence: number[] } | null>(null);
  const [paintColor, setPaintColor] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stabRef = useRef<number[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  const face = FACE_ORDER[faceIdx];

  useEffect(() => {
    let cancelled = false;
    async function start() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
      } catch {
        if (!cancelled) setCameraError("Camera unavailable or permission denied. Use the photo button instead.");
      }
    }
    start();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const extractCells = useCallback((source: CanvasImageSource, w: number, h: number): Array<[number, number, number]> => {
    const canvas = canvasRef.current ?? document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(source, 0, 0, w, h);
    const cells: Array<[number, number, number]> = [];
    const cw = w / n;
    const ch = h / n;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const x0 = Math.floor(c * cw + cw * 0.35);
        const y0 = Math.floor(r * ch + ch * 0.35);
        const x1 = Math.floor(c * cw + cw * 0.65);
        const y1 = Math.floor(r * ch + ch * 0.65);
        const img = ctx.getImageData(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0));
        const count = img.width * img.height;
        cells.push(medianRgb(img.data, count));
      }
    }
    return cells;
  }, [n]);

  const capture = useCallback(() => {
    const video = videoRef.current;
    if (!video || video.readyState < 2) return;
    const cells = extractCells(video, video.videoWidth, video.videoHeight);
    setCaptures((prev) => {
      const next = { ...prev, [face]: { cells } };
      if (faceIdx < FACE_ORDER.length - 1) {
        setFaceIdx(faceIdx + 1);
      } else {
        finishScan(next);
      }
      return next;
    });
    stabRef.current = [];
  }, [face, faceIdx, extractCells]);

  const finishScan = useCallback((caps: Record<number, FaceCapture>) => {
    const measured: Lab[] = [];
    for (const f of FACE_ORDER) {
      const cap = caps[f];
      if (!cap) { setCameraError("Missing face capture."); return; }
      const cellLabs = cap.cells.map(([r, g, b]) => rgbToLab(r, g, b));
      measured.push(medianLab(cellLabs));
    }
    const { colors, confidence } = assignFaceColors(measured);
    const facelets: number[] = [];
    const confs: number[] = [];
    for (let fi = 0; fi < FACE_ORDER.length; fi++) {
      for (let i = 0; i < n * n; i++) {
        facelets.push(colors[fi]);
        confs.push(confidence[fi]);
      }
    }
    setResult({ facelets, confidence: confs });
    setStep("review");
  }, [n]);

  useEffect(() => {
    if (step !== "camera" || !autoCapture) return;
    const id = setInterval(() => {
      const video = videoRef.current;
      if (!video || video.readyState < 2) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;
      const w = 64, h = 64;
      canvas.width = w; canvas.height = h;
      ctx.drawImage(video, 0, 0, w, h);
      const d = ctx.getImageData(0, 0, w, h).data;
      let sum = 0;
      for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2];
      const bright = sum / (d.length / 4 * 3);
      stabRef.current.push(bright);
      if (stabRef.current.length > 4) stabRef.current.shift();
      if (stabRef.current.length === 4) {
        const arr = stabRef.current;
        const spread = Math.max(...arr) - Math.min(...arr);
        if (spread < 4) capture();
      }
    }, 500);
    return () => clearInterval(id);
  }, [step, autoCapture, capture]);

  const onFile = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const img = new Image();
    img.onload = () => {
      const cells = extractCells(img, img.width, img.height);
      setCaptures((prev) => {
        const next = { ...prev, [face]: { cells } };
        if (faceIdx < FACE_ORDER.length - 1) setFaceIdx(faceIdx + 1);
        else finishScan(next);
        return next;
      });
      stabRef.current = [];
    };
    img.src = URL.createObjectURL(file);
    e.target.value = "";
  }, [face, faceIdx, extractCells, finishScan]);

  const rescanFace = (f: number) => {
    setCaptures((prev) => {
      const next = { ...prev };
      delete next[f];
      return next;
    });
    setResult(null);
    setFaceIdx(FACE_ORDER.indexOf(f));
    setStep("camera");
  };

  const correctSticker = (idx: number, color: number) => {
    setResult((r) => {
      if (!r) return r;
      const facelets = [...r.facelets];
      const confidence = [...r.confidence];
      facelets[idx] = color;
      confidence[idx] = 1;
      return { facelets, confidence };
    });
  };

  const lowConfidence = result?.confidence.map((c, i) => (c < 0.35 ? i : -1)).filter((i) => i >= 0) ?? [];

  if (step === "review" && result) {
    return (
      <div className="flex flex-col items-center gap-4 p-4 max-w-2xl mx-auto w-full">
        <h2 className="text-lg font-bold">Review scan</h2>
        <p className="text-sm text-dim text-center">
          {lowConfidence.length > 0
            ? `${lowConfidence.length} stickers have low confidence (outlined). Tap any sticker to fix it.`
            : "All stickers read confidently. Check the net before solving."}
        </p>
        <NetView n={n} facelets={result.facelets} highlight={lowConfidence} onStickerTap={(i) => correctSticker(i, paintColor)} />
        <div className="flex gap-2 flex-wrap justify-center">
          {FACE_COLORS.map((c, i) => (
            <button
              key={i}
              onClick={() => setPaintColor(i)}
              className={`w-9 h-9 rounded-md border-2 ${paintColor === i ? "border-white" : "border-transparent"}`}
              style={{ backgroundColor: c }}
              aria-label={`Paint ${FACE_NAMES[i]}`}
            />
          ))}
        </div>
        <p className="text-xs text-dim">Select a color above, then tap any sticker on the net to repaint it.</p>
        <div className="flex flex-col gap-2 w-full max-w-md">
          {FACE_ORDER.map((f) => (
            <button key={f} onClick={() => rescanFace(f)} className="touch-target px-4 rounded-md bg-panel2 border border-edge text-sm">
              Rescan {FACE_NAMES[f]} face
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <button onClick={onCancel} className="touch-target px-4 rounded-md bg-panel2 border border-edge">Cancel</button>
          <button onClick={() => onResult(result.facelets)} className="touch-target px-4 rounded-md bg-good/20 border border-good text-good font-semibold">
            Use this cube
          </button>
        </div>
        <p className="text-xs text-dim text-center">Photos are processed in memory only — nothing is uploaded or stored.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-4 p-4 max-w-2xl mx-auto w-full">
      <h2 className="text-lg font-bold">Scan cube — {FACE_NAMES[face]} face ({faceIdx + 1}/{FACE_ORDER.length})</h2>
      <p className="text-sm text-dim text-center">
        Hold the cube so the <span className="font-semibold" style={{ color: FACE_COLORS[face] }}>{FACE_NAMES[face]}</span> face fills the frame,
        flat and evenly lit. Avoid shadows and glare on the stickers.
      </p>
      <div className="relative w-full max-w-[480px] aspect-[4/3] bg-black rounded-xl overflow-hidden border border-edge">
        <video ref={videoRef} className="absolute inset-0 w-full h-full object-cover" playsInline muted />
        <div className="absolute inset-0 grid" style={{ gridTemplateColumns: "repeat(3,1fr)", gridTemplateRows: "repeat(3,1fr)" }}>
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className="border border-white/40" />
          ))}
        </div>
        {cameraError && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/70 p-4 text-center text-sm text-bad">
            {cameraError}
          </div>
        )}
      </div>
      <div className="flex gap-2 flex-wrap justify-center">
        <button onClick={capture} className="touch-target px-6 rounded-md bg-accent/20 border border-accent text-accent font-semibold">
          Capture
        </button>
        <button onClick={() => fileRef.current?.click()} className="touch-target px-4 rounded-md bg-panel2 border border-edge">
          Photo
        </button>
        <label className="flex items-center gap-1 text-xs text-dim touch-target px-2">
          <input type="checkbox" checked={autoCapture} onChange={(e) => setAutoCapture(e.target.checked)} /> Auto-capture
        </label>
        <button onClick={onCancel} className="touch-target px-4 rounded-md bg-panel2 border border-edge">Cancel</button>
      </div>
      <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onFile} />
      <canvas ref={canvasRef} className="hidden" />
      <div className="flex gap-1">
        {FACE_ORDER.map((f, i) => (
          <div key={f} className="w-6 h-6 rounded-sm border border-edge" style={{ backgroundColor: captures[f] ? FACE_COLORS[f] : "#222", opacity: captures[f] ? 1 : 0.4 }} title={FACE_NAMES[f]} />
        ))}
      </div>
      <p className="text-xs text-dim text-center">Images stay on your device. Nothing is uploaded.</p>
    </div>
  );
}
