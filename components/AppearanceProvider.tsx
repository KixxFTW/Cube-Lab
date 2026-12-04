"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type CubeStyle = "gan" | "classic";
export type Finish = "standard" | "frosted";

export interface Appearance {
  cubeStyle: CubeStyle;
  finish: Finish;
  brightness: number;
  setCubeStyle: (s: CubeStyle) => void;
  setFinish: (f: Finish) => void;
  setBrightness: (b: number) => void;
}

const AppearanceContext = createContext<Appearance | null>(null);

const DEFAULTS: Appearance = {
  cubeStyle: "gan",
  finish: "standard",
  brightness: 1,
  setCubeStyle: () => {},
  setFinish: () => {},
  setBrightness: () => {},
};

function sanitizeBrightness(b: unknown): number {
  return typeof b === "number" && Number.isFinite(b) ? Math.min(1.5, Math.max(0.5, b)) : 1;
}

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [cubeStyle, setCubeStyle] = useState<CubeStyle>("gan");
  const [finish, setFinish] = useState<Finish>("standard");
  const [brightness, setBrightness] = useState(1);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("cubeLab.appearance");
      if (!raw) return;
      const a = JSON.parse(raw);
      if (a.cubeStyle === "gan" || a.cubeStyle === "classic") setCubeStyle(a.cubeStyle);
      if (a.finish === "standard" || a.finish === "frosted") setFinish(a.finish);
      setBrightness(sanitizeBrightness(a.brightness));
    } catch {}
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("cubeLab.appearance", JSON.stringify({ cubeStyle, finish, brightness }));
    } catch {}
  }, [cubeStyle, finish, brightness]);

  const value: Appearance = {
    cubeStyle,
    finish,
    brightness: sanitizeBrightness(brightness),
    setCubeStyle,
    setFinish,
    setBrightness,
  };

  return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>;
}

/** Safe defaults (GAN stickerless, Standard, 1.0) when no provider exists. */
export function useAppearance(): Appearance {
  return useContext(AppearanceContext) ?? DEFAULTS;
}

/** Style / Finish / Brightness controls shared by every tab. */
export function AppearanceControls() {
  const { cubeStyle, finish, brightness, setCubeStyle, setFinish, setBrightness } = useAppearance();
  return (
    <>
      <label className="flex items-center gap-1.5">
        Style
        <select value={cubeStyle} onChange={(e) => setCubeStyle(e.target.value as CubeStyle)} aria-label="Cube style" className="bg-panel border border-edge rounded px-1.5 py-1 text-xs">
          <option value="gan">GAN stickerless</option>
          <option value="classic">Classic stickers</option>
        </select>
      </label>
      {cubeStyle === "gan" && (
        <label className="flex items-center gap-1.5">
          Finish
          <select value={finish} onChange={(e) => setFinish(e.target.value as Finish)} aria-label="Finish" className="bg-panel border border-edge rounded px-1.5 py-1 text-xs">
            <option value="standard">Standard</option>
            <option value="frosted">Frosted</option>
          </select>
        </label>
      )}
      <label className="flex items-center gap-1.5">
        Brightness
        <input type="range" min={0.5} max={1.5} step={0.05} value={brightness} onChange={(e) => setBrightness(Number(e.target.value))} aria-label="Brightness" className="w-20 accent-accent" />
        <span className="w-8 text-right tabular-nums">{brightness.toFixed(2)}</span>
      </label>
    </>
  );
}
