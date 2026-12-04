/**
 * Pure conversion between GAN/Kociemba URFDLB facelet strings and our
 * sticker array (face index * n*n + row * n + col, faces U,R,F,D,L,B).
 */

const GAN_FACE_ORDER = "URFDLB";

/** "UUUU..." (54 chars) -> number[] of color indices 0..5, or null if invalid. */
export function ganFaceletsToArray(facelets: string): number[] | null {
  if (typeof facelets !== "string" || facelets.length !== 54) return null;
  const out = new Array<number>(54);
  for (let i = 0; i < 54; i++) {
    const idx = GAN_FACE_ORDER.indexOf(facelets[i]);
    if (idx < 0) return null;
    out[i] = idx;
  }
  return out;
}

/** number[] of color indices -> "UUUU..." URFDLB string. */
export function arrayToGanFacelets(facelets: ArrayLike<number>): string {
  let out = "";
  for (let i = 0; i < facelets.length; i++) {
    const c = ((facelets[i] % 6) + 6) % 6;
    out += GAN_FACE_ORDER[c];
  }
  return out;
}
