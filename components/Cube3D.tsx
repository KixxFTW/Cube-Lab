"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Environment, ContactShadows } from "@react-three/drei";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three-stdlib";
import { stickerGeometry } from "@/lib/engine/cube";
import { FACES, faceOfNormal } from "@/lib/engine/faces";
import { CUBE_COLORS, resolveTileColor, MASKED_COLOR } from "@/lib/colors";
import { Vec3 } from "@/lib/engine/vec";
import type { Move } from "@/lib/engine/cube";
import type { AnimState } from "@/lib/engine/anim";
import { ActiveTurn, inTurnLayer, cubieCenters, commitTurn, commitTarget, canStartDrag, segmentAngle, moveSegments, moveSign } from "@/lib/dragMath";

export type { AnimState };

const QUARTER = Math.PI / 2;
// Sticker plane sits 0.01 above the 0.94 cubie body surface (center + 0.47).
const STICKER_LIFT = -0.02;

export function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

interface Props {
  n: number;
  facelets: number[];
  faceletsRef?: React.MutableRefObject<number[]>;
  stateVersion?: number;
  busy?: boolean;
  animRef?: React.MutableRefObject<AnimState>;
  onStickerTap?: (index: number) => void;
  onFaceDrag?: (move: Move, opts?: { animate?: boolean }) => void;
  apiRef?: React.MutableRefObject<((axis: "x" | "y" | "z", quarterTurns: number) => void) | null>;
  style?: "gan" | "classic";
  finish?: "standard" | "frosted";
  brightness?: number;
}

const tmpPos = new THREE.Vector3();
const Z_AXIS = new THREE.Vector3(0, 0, 1);

function Sticker({
  index,
  color,
  offset,
  quat,
  faceletsRef,
  onTap,
  onFaceDown,
  suppressTap,
}: {
  index: number;
  color: number;
  offset: THREE.Vector3;
  quat: THREE.Quaternion;
  faceletsRef?: React.MutableRefObject<number[]>;
  onTap?: (i: number) => void;
  onFaceDown?: (normal: Vec3, point: THREE.Vector3) => void;
  suppressTap?: React.MutableRefObject<boolean>;
}) {
  const mat = useRef<THREE.MeshBasicMaterial>(null);
  const lastColor = useRef(color);

  useFrame(() => {
    const fc = faceletsRef?.current?.[index];
    if (mat.current && fc !== undefined && fc !== lastColor.current) {
      lastColor.current = fc;
      mat.current.color.set(resolveTileColor(fc));
    }
  });

  return (
    <mesh
      position={offset}
      quaternion={quat}
      renderOrder={1}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        if (suppressTap) suppressTap.current = false;
        if (onFaceDown && e.face) {
          const wn = e.face.normal.clone().transformDirection(e.object.matrixWorld);
          const ax = Math.abs(wn.x) >= Math.abs(wn.y) && Math.abs(wn.x) >= Math.abs(wn.z)
            ? ([Math.sign(wn.x) || 1, 0, 0] as Vec3)
            : Math.abs(wn.y) >= Math.abs(wn.z)
              ? ([0, Math.sign(wn.y) || 1, 0] as Vec3)
              : ([0, 0, Math.sign(wn.z) || 1] as Vec3);
          onFaceDown(ax, e.point.clone());
        }
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (suppressTap?.current) {
          suppressTap.current = false;
          return;
        }
        onTap?.(index);
      }}
    >
      <planeGeometry args={[0.84, 0.84]} />
      <meshBasicMaterial
        ref={mat}
        color={resolveTileColor(color)}
        toneMapped
        polygonOffset
        polygonOffsetFactor={-2}
        polygonOffsetUnits={-2}
      />
    </mesh>
  );
}

interface StickerSpec {
  index: number;
  offset: THREE.Vector3;
  quat: THREE.Quaternion;
  color: number;
  normal: Vec3;
  isCenter: boolean;
}

interface GanAssets {
  coreGeom: RoundedBoxGeometry;
  slabGeom: RoundedBoxGeometry;
  capGeom: THREE.CylinderGeometry;
  bodyMat: THREE.MeshPhysicalMaterial;
  slabMats: THREE.MeshPhysicalMaterial[];
  capMats: THREE.MeshPhysicalMaterial[];
  maskedSlabMat: THREE.MeshPhysicalMaterial;
  maskedCapMat: THREE.MeshPhysicalMaterial;
}

function makeGanAssets(n: number, finish: "standard" | "frosted"): GanAssets {
  const seg = n >= 4 ? 2 : 4;
  const rough = finish === "frosted" ? 0.65 : 0.4;
  const coat = finish === "frosted" ? 0 : 0.25;
  const coatRough = finish === "frosted" ? 0.25 : 0.4;
  return {
    coreGeom: new RoundedBoxGeometry(0.94, 0.94, 0.94, seg, 0.06),
    slabGeom: new RoundedBoxGeometry(0.95, 0.95, 0.10, seg, 0.11),
    capGeom: new THREE.CylinderGeometry(0.3, 0.3, 0.015, 24),
    bodyMat: new THREE.MeshPhysicalMaterial({ color: "#101012", roughness: 0.6, metalness: 0 }),
    slabMats: CUBE_COLORS.map((c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: rough, clearcoat: coat, clearcoatRoughness: coatRough, envMapIntensity: 0.4, metalness: 0 })),
    capMats: CUBE_COLORS.map((c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.45, clearcoat: coat, clearcoatRoughness: coatRough, envMapIntensity: 0.4, metalness: 0 })),
    maskedSlabMat: new THREE.MeshPhysicalMaterial({ color: MASKED_COLOR, roughness: rough, clearcoat: coat, clearcoatRoughness: coatRough, envMapIntensity: 0.4, metalness: 0 }),
    maskedCapMat: new THREE.MeshPhysicalMaterial({ color: MASKED_COLOR, roughness: 0.45, clearcoat: coat, clearcoatRoughness: coatRough, envMapIntensity: 0.4, metalness: 0 }),
  };
}

const GAN_SLAB_DIST = 0.445;
const GAN_CAP_DIST = 0.5025;
const Y_AXIS = new THREE.Vector3(0, 1, 0);

function GanFace({
  index,
  color,
  normal,
  isCenter,
  assets,
  faceletsRef,
  onTap,
  onFaceDown,
  suppressTap,
}: {
  index: number;
  color: number;
  normal: Vec3;
  isCenter: boolean;
  assets: GanAssets;
  faceletsRef?: React.MutableRefObject<number[]>;
  onTap?: (i: number) => void;
  onFaceDown?: (normal: Vec3, point: THREE.Vector3) => void;
  suppressTap?: React.MutableRefObject<boolean>;
}) {
  const slab = useRef<THREE.Mesh>(null);
  const cap = useRef<THREE.Mesh>(null);
  const lastColor = useRef(color);
  const offset = useMemo(
    () => new THREE.Vector3(normal[0] * GAN_SLAB_DIST, normal[1] * GAN_SLAB_DIST, normal[2] * GAN_SLAB_DIST),
    [normal],
  );
  const quat = useMemo(
    () => new THREE.Quaternion().setFromUnitVectors(Z_AXIS, new THREE.Vector3(normal[0], normal[1], normal[2])),
    [normal],
  );
  const capOffset = useMemo(
    () => new THREE.Vector3(normal[0] * GAN_CAP_DIST, normal[1] * GAN_CAP_DIST, normal[2] * GAN_CAP_DIST),
    [normal],
  );
  const capQuat = useMemo(
    () => new THREE.Quaternion().setFromUnitVectors(Y_AXIS, new THREE.Vector3(normal[0], normal[1], normal[2])),
    [normal],
  );

  useFrame(() => {
    const fc = faceletsRef?.current?.[index];
    if (fc === undefined || fc === lastColor.current) return;
    lastColor.current = fc;
    const masked = typeof fc === "number" && fc < 0;
    if (slab.current) slab.current.material = masked ? assets.maskedSlabMat : assets.slabMats[fc];
    if (cap.current) cap.current.material = masked ? assets.maskedCapMat : assets.capMats[fc];
  });

  return (
    <>
      <mesh
        ref={slab}
        geometry={assets.slabGeom}
        material={color < 0 ? assets.maskedSlabMat : assets.slabMats[color]}
        position={offset}
        quaternion={quat}
        castShadow
        receiveShadow
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.stopPropagation();
          if (suppressTap) suppressTap.current = false;
          if (onFaceDown && e.face) {
            const wn = e.face.normal.clone().transformDirection(e.object.matrixWorld);
            const ax = Math.abs(wn.x) >= Math.abs(wn.y) && Math.abs(wn.x) >= Math.abs(wn.z)
              ? ([Math.sign(wn.x) || 1, 0, 0] as Vec3)
              : Math.abs(wn.y) >= Math.abs(wn.z)
                ? ([0, Math.sign(wn.y) || 1, 0] as Vec3)
                : ([0, 0, Math.sign(wn.z) || 1] as Vec3);
            onFaceDown(ax, e.point.clone());
          }
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (suppressTap?.current) {
            suppressTap.current = false;
            return;
          }
          onTap?.(index);
        }}
      />
      {isCenter && (
        <mesh ref={cap} geometry={assets.capGeom} material={color < 0 ? assets.maskedCapMat : assets.capMats[color]} position={capOffset} quaternion={capQuat} castShadow />
      )}
    </>
  );
}

function Cubie({
  center,
  n,
  stickers,
  animRef,
  onFaceDown,
  onStickerTap,
  suppressTap,
  turnRef,
  faceletsRef,
  style,
  assets,
}: {
  center: Vec3;
  n: number;
  stickers: StickerSpec[];
  animRef?: React.MutableRefObject<AnimState>;
  onFaceDown?: (normal: Vec3, point: THREE.Vector3) => void;
  onStickerTap?: (i: number) => void;
  suppressTap?: React.MutableRefObject<boolean>;
  turnRef?: React.RefObject<ActiveTurn | null>;
  faceletsRef?: React.MutableRefObject<number[]>;
  style: "gan" | "classic";
  assets?: GanAssets;
}) {
  const group = useRef<THREE.Group>(null);
  const base = useMemo(() => new THREE.Vector3(center[0], center[1], center[2]), [center]);
  const axisV = useMemo(() => new THREE.Vector3(), []);
  const quat = useMemo(() => new THREE.Quaternion(), []);
  const bodyMat = useRef<THREE.MeshStandardMaterial>(null);

  useFrame(() => {
    const g = group.current;
    if (!g) return;
    const a = animRef?.current;
    const mv = a?.move ?? null;
    const t = turnRef?.current;
    let animating = false;
    if (t && inTurnLayer(center, t, n)) {
      const ang = t.angle;
      axisV.set(t.axis[0], t.axis[1], t.axis[2]);
      tmpPos.copy(base).applyAxisAngle(axisV, ang);
      quat.setFromAxisAngle(axisV, ang);
      g.position.copy(tmpPos);
      g.quaternion.copy(quat);
      animating = true;
    } else if (mv && a) {
      const maxC = (n - 1) / 2;
      const coord = center[0] * mv.axis[0] + center[1] * mv.axis[1] + center[2] * mv.axis[2];
      const c = Math.max(-maxC, Math.min(maxC, coord));
      if (mv.layers.includes(c)) {
        const p = Math.min(1, Math.max(0, (performance.now() - a.start) / a.dur));
        const ang = segmentAngle(p, moveSegments(mv.angle), moveSign(mv.angle));
        axisV.set(mv.axis[0], mv.axis[1], mv.axis[2]);
        tmpPos.copy(base).applyAxisAngle(axisV, ang);
        quat.setFromAxisAngle(axisV, ang);
        g.position.copy(tmpPos);
        g.quaternion.copy(quat);
        animating = true;
      }
    }
    if (!animating) {
      g.position.copy(base);
      g.quaternion.identity();
    }
    if (bodyMat.current) bodyMat.current.color.set(animating ? "#1a1a1e" : "#0a0d12");
  });

  const gan = style === "gan" && assets;
  return (
    <group ref={group} position={base}>
      {gan ? (
        <mesh geometry={assets!.coreGeom} material={assets!.bodyMat} castShadow receiveShadow />
      ) : (
        <mesh
          onPointerDown={(e) => {
            if (e.button !== 0 || !onFaceDown || !e.face) return;
            e.stopPropagation();
            const wn = e.face.normal.clone().transformDirection(e.object.matrixWorld);
            const ax = Math.abs(wn.x) >= Math.abs(wn.y) && Math.abs(wn.x) >= Math.abs(wn.z)
              ? ([Math.sign(wn.x) || 1, 0, 0] as Vec3)
              : Math.abs(wn.y) >= Math.abs(wn.z)
                ? ([0, Math.sign(wn.y) || 1, 0] as Vec3)
                : ([0, 0, Math.sign(wn.z) || 1] as Vec3);
            onFaceDown(ax, e.point.clone());
          }}
        >
          <boxGeometry args={[0.94, 0.94, 0.94]} />
          <meshStandardMaterial ref={bodyMat} color="#0a0d12" roughness={0.6} />
        </mesh>
      )}
      {stickers.map((s) =>
        gan ? (
          <GanFace
            key={s.index}
            index={s.index}
            color={s.color}
            normal={s.normal}
            isCenter={s.isCenter}
            assets={assets!}
            faceletsRef={faceletsRef}
            onTap={onStickerTap}
            onFaceDown={onFaceDown}
            suppressTap={suppressTap}
          />
        ) : (
          <Sticker
            key={s.index}
            index={s.index}
            color={s.color}
            offset={s.offset}
            quat={s.quat}
            faceletsRef={faceletsRef}
            onTap={onStickerTap}
            onFaceDown={onFaceDown}
            suppressTap={suppressTap}
          />
        ),
      )}
    </group>
  );
}

function CubieLayer({
  n,
  animRef,
  onFaceDown,
  onStickerTap,
  suppressTap,
  turnRef,
  faceletsRef,
  style,
  finish,
}: {
  n: number;
  animRef?: React.MutableRefObject<AnimState>;
  onFaceDown?: (normal: Vec3, point: THREE.Vector3) => void;
  onStickerTap?: (i: number) => void;
  suppressTap?: React.MutableRefObject<boolean>;
  turnRef?: React.RefObject<ActiveTurn | null>;
  faceletsRef?: React.MutableRefObject<number[]>;
  style: "gan" | "classic";
  finish: "standard" | "frosted";
}) {
  const geom = useMemo(() => stickerGeometry(n), [n]);
  const assets = useMemo(() => (style === "gan" ? makeGanAssets(n, finish) : undefined), [n, style, finish]);
  const cubies = useMemo(() => {
    const map = new Map<string, { center: Vec3; stickers: StickerSpec[] }>();
    for (const c of cubieCenters(n)) map.set(c.join(","), { center: c, stickers: [] });
    geom.forEach((g, i) => {
      const c: Vec3 = [
        g.pos[0] - g.normal[0] * 0.5,
        g.pos[1] - g.normal[1] * 0.5,
        g.pos[2] - g.normal[2] * 0.5,
      ];
      const key = c.join(",");
      let entry = map.get(key);
      if (!entry) {
        entry = { center: c, stickers: [] };
        map.set(key, entry);
      }
      entry.stickers.push({
        index: i,
        offset: new THREE.Vector3(
          g.pos[0] - c[0] + g.normal[0] * STICKER_LIFT,
          g.pos[1] - c[1] + g.normal[1] * STICKER_LIFT,
          g.pos[2] - c[2] + g.normal[2] * STICKER_LIFT,
        ),
        quat: new THREE.Quaternion().setFromUnitVectors(
          Z_AXIS,
          new THREE.Vector3(g.normal[0], g.normal[1], g.normal[2]),
        ),
        color: faceletsRef?.current?.[i] ?? 0,
        normal: g.normal,
        isCenter: c.filter((v) => v !== 0).length === 1,
      });
    });
    return [...map.values()];
  }, [n, geom, faceletsRef]);
  return (
    <group>
      {cubies.map((cb) => (
        <Cubie
          key={cb.center.join(",")}
          center={cb.center}
          n={n}
          stickers={cb.stickers}
          animRef={animRef}
          onFaceDown={onFaceDown}
          onStickerTap={onStickerTap}
          suppressTap={suppressTap}
          turnRef={turnRef}
          faceletsRef={faceletsRef}
          style={style}
          assets={assets}
        />
      ))}
    </group>
  );
}

interface TurnState extends ActiveTurn {
  target: number;
  from: number;
  phase: "drag" | "anim" | "hold";
  commitMove: Move | null;
  committed: boolean;
  progress: number;
  animDur: number;
  holdStart: number;
}

function Scene({ n, facelets, faceletsRef, stateVersion, busy, animRef, onStickerTap, onFaceDrag, apiRef, style = "gan", finish = "standard", brightness = 1 }: Props) {
  const geom = useMemo(() => stickerGeometry(n), [n]);
  // When no external faceletsRef is provided (e.g. PracticeCube), fall back to a
  // ref synced from the facelets prop so sticker colors always reflect state.
  const fallbackFaceletsRef = useRef(facelets);
  fallbackFaceletsRef.current = facelets;
  const effectiveFaceletsRef = faceletsRef ?? fallbackFaceletsRef;
  const turntable = useRef<THREE.Group>(null);
  const dragging = useRef(false);
  const camAnim = useRef<{
    fromPos: THREE.Vector3;
    toPos: THREE.Vector3;
    fromUp: THREE.Vector3;
    toUp: THREE.Vector3;
    start: number;
    dur: number;
  } | null>(null);
  const faceDrag = useRef<{
    n: THREE.Vector3;
    p: THREE.Vector3;
    center: THREE.Vector3;
    right: THREE.Vector3;
    up: THREE.Vector3;
    radius: number;
    acc: number;
    dir?: { v: THREE.Vector3; mul: number };
    lastProj?: number;
  } | null>(null);
  const turn = useRef<TurnState | null>(null);
  const suppressTap = useRef(false);
  const [controlsEnabled, setControlsEnabled] = useState(true);
  const spin = useRef({
    active: false,
    lx: 0,
    ly: 0,
    vx: 0,
    vy: 0,
  });
  const sphereRef = useRef<THREE.Mesh>(null);
  const snapAnim = useRef<{
    y0: number;
    x0: number;
    y1: number;
    x1: number;
    start: number;
    dur: number;
  } | null>(null);
  const { camera, gl } = useThree();
  const debug = useMemo(
    () => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("debug") === "1",
    [],
  );
  const frameNo = useRef(0);
  const turnActive = useRef(false);
  const debugLog = useRef<{ frame: number; angle: number; attached: number; colors: string }[]>([]);
  const raycaster = useMemo(() => new THREE.Raycaster(), []);
  const plane = useMemo(() => new THREE.Plane(), []);
  const ndc = useMemo(() => new THREE.Vector2(), []);
  const hitP = useMemo(() => new THREE.Vector3(), []);

  const startFaceDrag = useCallback((normal: Vec3, point: THREE.Vector3) => {
    if (!onFaceDrag) return;
    const a = animRef?.current;
    if (busy) return;
    if (!canStartDrag(turn.current, !!a?.move, a?.pauseUntil ?? 0, performance.now())) return;
    const fi = faceOfNormal(normal);
    if (fi < 0) return;
    const f = FACES[fi];
    const nv = new THREE.Vector3(normal[0], normal[1], normal[2]);
    const right = new THREE.Vector3(f.right[0], f.right[1], f.right[2]);
    const up = new THREE.Vector3(f.up[0], f.up[1], f.up[2]);
    const center = nv.clone().multiplyScalar(point.dot(nv));
    const offset = point.clone().sub(center);
    faceDrag.current = {
      n: nv,
      p: point.clone(),
      center,
      right,
      up,
      radius: offset.length(),
      acc: 0,
    };
    const maxC = (n - 1) / 2;
    const axis: Vec3 = [normal[0], normal[1], normal[2]];
    turn.current = {
      axis, coord: maxC, angle: 0, target: 0, from: 0,
      phase: "drag", commitMove: null, committed: false,
      progress: 0, animDur: 180, holdStart: 0,
    };
    dragging.current = true;
    setControlsEnabled(false);
  }, [onFaceDrag, n, animRef, busy]);

  useEffect(() => {
    const onMove = (ev: PointerEvent) => {
      const d = faceDrag.current;
      if (!d) return;
      const rect = gl.domElement.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      ndc.set(
        ((ev.clientX - rect.left) / rect.width) * 2 - 1,
        -((ev.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(ndc, camera);
      plane.normal.copy(d.n);
      plane.constant = -d.n.dot(d.p);
      const q = raycaster.ray.intersectPlane(plane, hitP);
      if (!q) return;
      const setDrag = (ang: number) => {
        const clamped = Math.max(-QUARTER * 1.15, Math.min(QUARTER * 1.15, ang));
        const t = turn.current;
        if (t) t.angle = clamped;
        if (Math.abs(clamped) > 0.15) suppressTap.current = true;
      };
      if (d.radius > 0.3) {
        const o0 = d.p.clone().sub(d.center);
        const o1 = hitP.clone().sub(d.center);
        const a0 = Math.atan2(o0.dot(d.up), o0.dot(d.right));
        const a1 = Math.atan2(o1.dot(d.up), o1.dot(d.right));
        const dAngle = ((a1 - a0 + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
        d.acc += dAngle;
        setDrag(Math.max(-QUARTER * 1.15, Math.min(QUARTER * 1.15, d.acc)));
      } else {
        const delta = q.clone().sub(d.p);
        const s = delta.dot(d.right);
        const u = delta.dot(d.up);
        if (!d.dir) {
          if (Math.abs(s) < 0.1 && Math.abs(u) < 0.1) return;
          const horizontal = Math.abs(s) >= Math.abs(u);
          d.dir = horizontal
            ? { v: d.right, mul: -1 }
            : { v: d.up, mul: 1 };
          d.lastProj = 0;
        }
        const proj = delta.dot(d.dir.v);
        d.acc += (proj - (d.lastProj ?? 0)) * d.dir.mul * 1.75;
        d.lastProj = proj;
        setDrag(Math.max(-QUARTER * 1.15, Math.min(QUARTER * 1.15, d.acc)));
      }
    };
    const onUp = () => {
      const d = faceDrag.current;
      const t = turn.current;
      if (d && t && !t.committed) {
        t.committed = true;
        const turns = commitTurn(d.acc);
        const maxC = (n - 1) / 2;
        if (turns !== 0 && onFaceDrag) {
          const angle = turns > 0 ? 3 : 1;
          const fi = faceOfNormal([d.n.x, d.n.y, d.n.z]);
          const fname = fi >= 0 ? FACES[fi].name : "?";
          const axis: Vec3 = [d.n.x, d.n.y, d.n.z];
          t.commitMove = { axis, angle, layers: [maxC], label: fname + (angle === 3 ? "'" : "") };
          t.target = commitTarget(turns);
        } else {
          t.commitMove = null;
          t.target = 0;
        }
        t.from = t.angle;
        t.phase = "anim";
        t.progress = 0;
        t.animDur = 180;
      }
      faceDrag.current = null;
      dragging.current = false;
      setControlsEnabled(true);
    };
    const onCancel = () => {
      const t = turn.current;
      if (t && t.phase === "drag" && !t.committed) {
        t.committed = true;
        t.commitMove = null;
        t.target = 0;
        t.from = t.angle;
        t.phase = "anim";
        t.progress = 0;
        t.animDur = 140;
      }
      faceDrag.current = null;
      dragging.current = false;
      setControlsEnabled(true);
    };
    const onSpinMove = (ev: PointerEvent) => {
      const s = spin.current;
      if (!s.active) return;
      const g = turntable.current;
      if (!g) return;
      const dx = ev.clientX - s.lx;
      const dy = ev.clientY - s.ly;
      s.lx = ev.clientX;
      s.ly = ev.clientY;
      const k = 0.008;
      g.rotation.y += dx * k;
      g.rotation.x = Math.max(-1.2, Math.min(1.2, g.rotation.x + dy * k));
      s.vx = dx * k;
      s.vy = dy * k;
    };
    const onSpinUp = () => {
      spin.current.active = false;
      dragging.current = false;
      const g = turntable.current;
      if (g) {
        const step = Math.PI / 2;
        const ty = Math.round(g.rotation.y / step) * step;
        const tx = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, Math.round(g.rotation.x / step) * step));
        if (Math.abs(ty - g.rotation.y) > 0.01 || Math.abs(tx - g.rotation.x) > 0.01) {
          snapAnim.current = { y0: g.rotation.y, x0: g.rotation.x, y1: ty, x1: tx, start: performance.now(), dur: 260 };
        }
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointermove", onSpinMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointerup", onSpinUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("pointercancel", onSpinUp);
    window.addEventListener("pointerleave", onCancel);
    window.addEventListener("lostpointercapture", onCancel);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointermove", onSpinMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointerup", onSpinUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("pointercancel", onSpinUp);
      window.removeEventListener("pointerleave", onCancel);
      window.removeEventListener("lostpointercapture", onCancel);
    };
  }, [camera, gl, n, onFaceDrag, raycaster, plane, ndc, hitP]);

  useLayoutEffect(() => {
    turn.current = null;
  }, [stateVersion]);

  const startSpin = useCallback((e: any) => {
    if (e.button !== 0) return;
    const sphere = sphereRef.current;
    if (!sphere) return;
    const blocked = e.intersections?.some(
      (i: any) => i.object !== sphere && i.distance < e.distance - 0.01,
    );
    if (blocked) return;
    spin.current.active = true;
    spin.current.lx = e.clientX ?? e.nativeEvent?.clientX ?? 0;
    spin.current.ly = e.clientY ?? e.nativeEvent?.clientY ?? 0;
    spin.current.vx = 0;
    spin.current.vy = 0;
    dragging.current = true;
  }, []);

  useEffect(() => {
    if (!apiRef) return;
    apiRef.current = (axis, quarterTurns) => {
      const k = axis === "x" ? new THREE.Vector3(1, 0, 0) : axis === "y" ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
      const angle = (quarterTurns * Math.PI) / 2;
      camAnim.current = {
        fromPos: camera.position.clone(),
        toPos: camera.position.clone().applyAxisAngle(k, angle),
        fromUp: camera.up.clone(),
        toUp: camera.up.clone().applyAxisAngle(k, angle),
        start: performance.now(),
        dur: 320,
      };
    };
    return () => { apiRef.current = null; };
  }, [apiRef, camera]);
  useFrame((_, delta) => {
    const g = turntable.current;
    if (!g) return;
    const ca = camAnim.current;
    if (ca) {
      const raw = Math.min(1, Math.max(0, (performance.now() - ca.start) / ca.dur));
      const t = easeInOutCubic(raw);
      camera.position.lerpVectors(ca.fromPos, ca.toPos, t);
      camera.up.lerpVectors(ca.fromUp, ca.toUp, t).normalize();
      camera.lookAt(0, 0, 0);
      if (raw >= 1) camAnim.current = null;
    }
    const sa = snapAnim.current;
    if (sa) {
      const raw = Math.min(1, Math.max(0, (performance.now() - sa.start) / sa.dur));
      const t = easeInOutCubic(raw);
      g.rotation.y = sa.y0 + (sa.y1 - sa.y0) * t;
      g.rotation.x = sa.x0 + (sa.x1 - sa.x0) * t;
      if (raw >= 1) snapAnim.current = null;
    }
    frameNo.current += 1;
    const activeNow = !!turn.current;
    if (debug && activeNow) {
      const t = turn.current;
      const attached = t ? geom.filter((g) => inTurnLayer(g.pos, t, n)).length : 0;
      const fl = faceletsRef?.current;
      const colors = [0, 13, 26]
        .map((i) => (fl && fl[i] !== undefined ? resolveTileColor(fl[i]) : "?"))
        .join(",");
      debugLog.current.push({
        frame: frameNo.current,
        angle: t ? +(t.angle * (180 / Math.PI)).toFixed(1) : 0,
        attached,
        colors,
      });
      if (debugLog.current.length > 5) debugLog.current.shift();
    } else if (debug && turnActive.current && debugLog.current.length > 0) {
      console.log("[Cube3D turn end] last frames:");
      for (const l of debugLog.current) {
        console.log(`  frame ${l.frame} | angle ${l.angle}° | attached ${l.attached} | colors ${l.colors}`);
      }
      debugLog.current = [];
    }
    turnActive.current = activeNow;
    const t = turn.current;
    if (t?.phase === "anim") {
      t.progress = Math.min(1, t.progress + (delta * 1000) / t.animDur);
      t.angle = t.from + (t.target - t.from) * easeInOutCubic(t.progress);
      if (t.progress >= 1) {
        t.angle = t.target;
        if (t.commitMove && onFaceDrag) {
          onFaceDrag(t.commitMove, { animate: false });
          t.phase = "hold";
          t.holdStart = performance.now();
        } else {
          turn.current = null;
        }
      }
    } else if (t?.phase === "hold") {
      if (performance.now() - t.holdStart > 500) {
        console.warn("[Cube3D] turn hold timed out, clearing");
        turn.current = null;
      }
    }
    const s = spin.current;
    if (!s.active && !sa && Math.abs(s.vx) + Math.abs(s.vy) > 0.0008) {
      g.rotation.y += s.vx;
      g.rotation.x = Math.max(-1.2, Math.min(1.2, g.rotation.x + s.vy));
      s.vx *= 0.93;
      s.vy *= 0.93;
    }
  });

  return (
    <>
      {style === "gan" ? (
        <>
          <ambientLight intensity={0.25 * brightness} />
          <directionalLight position={[4, 6, 5]} intensity={1.0 * brightness} castShadow shadow-mapSize={[1024, 1024]} shadow-camera-near={0.5} shadow-camera-far={20} />
          <directionalLight position={[-4, -2, -5]} intensity={0.2 * brightness} />
          <Environment preset="studio" environmentIntensity={0.15 * brightness} />
          <ContactShadows position={[0, -1.05, 0]} opacity={0.42} scale={7} blur={2.6} far={2.2} resolution={512} />
        </>
      ) : (
        <>
          <ambientLight intensity={0.55 * brightness} />
          <hemisphereLight args={["#ffffff", "#dbe3ec", 0.75]} />
          <directionalLight position={[4, 6, 4]} intensity={1.1 * brightness} />
          <directionalLight position={[-4, -2, -4]} intensity={0.4 * brightness} />
          <directionalLight position={[0, -5, 2]} intensity={0.25 * brightness} color="#7dd3fc" />
        </>
      )}
      <group ref={turntable}>
        <CubieLayer
          n={n}
          animRef={animRef}
          onFaceDown={startFaceDrag}
          style={style}
          finish={finish}
          onStickerTap={onStickerTap}
          suppressTap={suppressTap}
          turnRef={turn}
          faceletsRef={effectiveFaceletsRef}
        />
      </group>
      <mesh
        ref={sphereRef}
        onPointerDown={startSpin}
      >
        <sphereGeometry args={[30, 16, 16]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} side={THREE.BackSide} />
      </mesh>
      <OrbitControls
        enabled={controlsEnabled}
        enableRotate={false}
        enablePan={false}
        enableDamping
        dampingFactor={0.08}
        minDistance={3}
        maxDistance={14}
        onStart={() => { dragging.current = true; camAnim.current = null; }}
        onEnd={() => { dragging.current = false; }}
      />
    </>
  );
}

export default function Cube3D(props: Props) {
  return (
    <div className="absolute inset-0 cursor-grab active:cursor-grabbing">
      <Canvas camera={{ position: [4.5, 3.5, 5.5], fov: 40, near: 0.5, far: 50 }} dpr={[1, 2]} gl={{ antialias: true, alpha: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 0.8 * (Number.isFinite(props.brightness) ? (props.brightness as number) : 1) }}>
        <Scene {...props} />
      </Canvas>
    </div>
  );
}
