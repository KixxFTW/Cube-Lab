import { Vec3 } from "./engine/vec";
import { rotateVecRad } from "./engine/faces";

export const QUARTER = Math.PI / 2;
export const DRAG_COMMIT_RAD = (26 * Math.PI) / 180;

/**
 * The single transient value allowed to deviate from engine state.
 * `coord` is the rounded grid coordinate of the dragged layer.
 * `angle` is the current visual rotation in radians.
 */
export interface ActiveTurn {
  axis: Vec3;
  coord: number;
  angle: number;
}

/** Rounded grid coordinate of a point along the turn axis. */
export function layerCoord(pos: Vec3, axis: Vec3, n: number): number {
  const maxC = (n - 1) / 2;
  const raw = pos[0] * axis[0] + pos[1] * axis[1] + pos[2] * axis[2];
  return Math.max(-maxC, Math.min(maxC, Math.round(raw)));
}

export function inTurnLayer(pos: Vec3, turn: ActiveTurn, n: number): boolean {
  return layerCoord(pos, turn.axis, n) === turn.coord;
}

/** All n³ cubie center positions on the integer grid (includes the core). */
export function cubieCenters(n: number): Vec3[] {
  const maxC = (n - 1) / 2;
  const out: Vec3[] = [];
  for (let x = -maxC; x <= maxC; x++)
    for (let y = -maxC; y <= maxC; y++)
      for (let z = -maxC; z <= maxC; z++)
        out.push([x, y, z]);
  return out;
}

/** Purely geometric layer membership: rounded grid coord on axis === layer. */
export function cubieInLayer(center: Vec3, axis: Vec3, layer: number, n: number): boolean {
  return layerCoord(center, axis, n) === layer;
}

/** Rotate a vector by the active turn; identity when null. */
export function applyTurnVec(v: Vec3, turn: ActiveTurn | null): Vec3 {
  return turn ? rotateVecRad(v, turn.axis, turn.angle) : v;
}

/**
 * Release decision. Returns the committed quarter-turn direction
 * (-1, 0, +1). A drag commits at most one move (debounce).
 */
export function commitTurn(angle: number): -1 | 0 | 1 {
  if (Math.abs(angle) < DRAG_COMMIT_RAD) return 0;
  return angle > 0 ? 1 : -1;
}

/** Animation target angle in radians for a committed turn. */
export function commitTarget(turns: -1 | 0 | 1): number {
  return turns * QUARTER;
}

/**
 * Whether a new drag may start. Only one turn may be active;
 * queued/playing animations block new drags.
 */
export function canStartDrag(
  turn: ActiveTurn | null,
  animMoveActive: boolean,
  pauseUntil: number,
  now: number,
): boolean {
  if (turn) return false;
  if (animMoveActive) return false;
  if (pauseUntil > now) return false;
  return true;
}

export function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/** Quarter-turn count → segment count (half turns play as two quarters). */
export function moveSegments(angle: number): 1 | 2 {
  return angle === 2 ? 2 : 1;
}

/** Turn direction sign matching the renderer's existing convention. */
export function moveSign(angle: number): 1 | -1 {
  return angle === 3 ? 1 : -1;
}

/**
 * Angle (radians) for a move at progress 0..1.
 * Half turns (segments=2) play as two eased 90° steps with continuous angle.
 */
export function segmentAngle(progress: number, segments: number, sign: 1 | -1): number {
  const p = Math.min(1, Math.max(0, progress));
  const total = p * segments;
  const seg = Math.min(Math.floor(total), segments - 1);
  const local = total - seg;
  return sign * QUARTER * (seg + easeInOutCubic(local));
}

/**
 * Animation dedupe: a move id may be animated at most once.
 * Returns true the first time an id is claimed, false afterwards.
 */
export function claimAnimation(animated: Set<number>, id: number): boolean {
  if (animated.has(id)) return false;
  animated.add(id);
  return true;
}
