/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, Root } from "react-dom/client";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("next/dynamic", () => ({
  default: () => () => null,
}));

vi.mock("../components/Cube3D", () => ({
  default: () => null,
}));

vi.mock("@/components/Scan", () => ({
  default: () => null,
}));

vi.mock("../lib/smartCube", () => ({
  isBluetoothSupported: () => false,
  connectCube: vi.fn(),
  handleGanMoveEvent: vi.fn(),
}));

import Home from "../app/page";

const OUTER_3 = new Set(["U", "U'", "U2", "D", "D'", "D2", "R", "R'", "R2", "L", "L'", "L2", "F", "F'", "F2", "B", "B'", "B2"]);
const OUTER_2 = new Set(["U", "U'", "U2", "R", "R'", "R2", "F", "F'", "F2"]);

let root: Root | null = null;
let container: HTMLDivElement | null = null;

async function renderHome() {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(<Home />);
  });
}

function historyTokens(): string[] {
  const text = container!.querySelector('[data-testid="move-history"]')?.textContent?.trim() ?? "";
  if (!text || text === "—") return [];
  return text.split(/\s+/);
}

async function clickScramble() {
  const scrambleBtn = container!.querySelector('[data-testid="scramble"]') as HTMLButtonElement;
  await act(async () => {
    scrambleBtn.click();
  });
}

afterEach(async () => {
  await act(async () => {
    root?.unmount();
  });
  container?.remove();
  root = null;
  container = null;
});

describe("Scramble button", () => {
  it("3x3 scramble history contains only outer moves", async () => {
    await renderHome();
    await clickScramble();
    const tokens = historyTokens();
    expect(tokens.length).toBe(20);
    for (const t of tokens) {
      expect(OUTER_3.has(t), t).toBe(true);
      expect(t).not.toMatch(/w|[MESxyz]/);
    }
  });

  it("2x2 scramble history contains only U R F", async () => {
    await renderHome();
    const select = container!.querySelector('[data-testid="puzzle-select"]') as HTMLSelectElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!;
      setter.call(select, "2x2");
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await clickScramble();
    const tokens = historyTokens();
    expect(tokens.length).toBe(20);
    for (const t of tokens) expect(OUTER_2.has(t), t).toBe(true);
  });
});
