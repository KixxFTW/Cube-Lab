import { connectGanCube, GanCubeConnection, GanCubeEvent } from "gan-web-bluetooth";
import { Observable } from "rxjs";
import { handleGanMoveEvent } from "./ganMoves";

export type { GanCubeEvent };
export { handleGanMoveEvent };

export interface SmartCube {
  deviceName: string;
  events$: Observable<GanCubeEvent>;
  requestFacelets(): Promise<void>;
  requestBattery(): Promise<void>;
  requestReset(): Promise<void>;
  disconnect(): Promise<void>;
}

export function isBluetoothSupported(): boolean {
  return typeof navigator !== "undefined" && "bluetooth" in navigator;
}

export async function connectCube(): Promise<SmartCube> {
  const conn: GanCubeConnection = await connectGanCube();
  return {
    deviceName: conn.deviceName,
    events$: conn.events$,
    requestFacelets: () => conn.sendCubeCommand({ type: "REQUEST_FACELETS" }),
    requestBattery: () => conn.sendCubeCommand({ type: "REQUEST_BATTERY" }),
    requestReset: () => conn.sendCubeCommand({ type: "REQUEST_RESET" }),
    disconnect: () => conn.disconnect(),
  };
}
