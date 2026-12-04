import type { Move } from "./cube";

export interface AnimState {
  move: Move | null;
  start: number;
  dur: number;
  pauseUntil?: number;
}
