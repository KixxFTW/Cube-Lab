import type { Move } from "./engine/cube";
import { parseMove } from "./engine/cube";

export interface GanMoveResult {
  move: Move | null;
  serial: number;
}

/**
 * Convert a GAN MOVE event to our Move, deduped by serial number.
 * Returns move=null for duplicates or unparseable notation.
 */
export function handleGanMoveEvent(
  ev: { serial: number; move: string },
  lastSerial: number,
  n = 3,
): GanMoveResult {
  if (ev.serial === lastSerial) return { move: null, serial: lastSerial };
  const move = parseMove(n, ev.move);
  return { move, serial: ev.serial };
}
