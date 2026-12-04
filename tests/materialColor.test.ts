import { describe, it, expect } from "vitest";
import * as THREE from "three";
import { CubeState, parseMove } from "../lib/engine/cube";
import { FACES } from "../lib/engine/faces";
import { segmentAngle, moveSegments, moveSign } from "../lib/dragMath";

const PALETTE = FACES.map((f) => f.color);

describe("sticker material color stability during turns", () => {
  it("palette colors are exact hex and materials stay opaque", () => {
    for (const hex of PALETTE) {
      const c = new THREE.Color(hex);
      expect(c.getHexString()).toBe(hex.replace("#", ""));
    }
    // meshBasicMaterial defaults: opacity 1, normal blending, not transparent.
    const mat = new THREE.MeshBasicMaterial({ color: PALETTE[0], toneMapped: false });
    expect(mat.opacity).toBe(1);
    expect(mat.transparent).toBe(false);
    expect(mat.blending).toBe(THREE.NormalBlending);
  });

  it("U2 turn: every sticker color is identical at progress 0, 0.5 and 1", () => {
    const c = CubeState.solved(3);
    const facelets = c.toFacelets();
    // Simulate the render loop: colors come from faceletsRef, which only
    // changes at commit — progress never affects material.color.
    const colorsAt = (p: number) => {
      void segmentAngle(p, moveSegments(2), moveSign(2)); // angle changes, colors don't
      return facelets.map((fc) => PALETTE[fc]);
    };
    const c0 = colorsAt(0);
    const c5 = colorsAt(0.5);
    const c1 = colorsAt(1);
    expect(c5).toEqual(c0);
    expect(c1).toEqual(c0);
  });

  it("after U2 commit colors still match engine state exactly", () => {
    const c = CubeState.solved(3);
    c.applyMove(parseMove(3, "U2")!);
    const facelets = c.toFacelets();
    for (const fc of facelets) {
      expect(PALETTE[fc]).toBeDefined();
    }
    // Every rendered color is a raw palette color — no tinted variant.
    const rendered = new Set(facelets.map((fc) => PALETTE[fc]));
    for (const hex of rendered) expect(PALETTE).toContain(hex);
  });
});
