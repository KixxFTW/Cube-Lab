/**
 * Shared cube palette, indexed by face order U,R,F,D,L,B.
 * Stickerless-style approximations — adjust here to match a photo.
 */
export const CUBE_COLORS = [
  "#e8e8e8", // U white
  "#c4161c", // R red
  "#009a4a", // F green
  "#f5c400", // D yellow
  "#f26200", // L orange
  "#0a3fc4", // B blue
] as const;

export const CUBE_COLOR_NAMES = ["U", "R", "F", "D", "L", "B"] as const;

/** Dark gray used for masked / unknown stickers. Never the default material color. */
export const MASKED_COLOR = "#3a3a3f";

const FACE_INDEX: Record<string, number> = { U: 0, R: 1, F: 2, D: 3, L: 4, B: 5 };

const COLOR_NAME_INDEX: Record<string, number> = {
  white: 0,
  red: 1,
  green: 2,
  yellow: 3,
  orange: 4,
  blue: 5,
};

function unknownColor(value: unknown): string {
  if (process.env.NODE_ENV !== "production") {
    throw new Error(`colorOf: unknown color value ${JSON.stringify(value)}`);
  }
  return MASKED_COLOR;
}

/**
 * Resolve a face index (0-5), a face letter (U D L R F B) or a color name
 * (white red green yellow orange blue) to a palette color.
 */
export function colorOf(value: number | string): string {
  if (typeof value === "number") {
    if (Number.isInteger(value) && value >= 0 && value < CUBE_COLORS.length) {
      return CUBE_COLORS[value];
    }
    return unknownColor(value);
  }
  const key = value.trim();
  const upper = key.toUpperCase();
  if (upper.length === 1 && upper in FACE_INDEX) return CUBE_COLORS[FACE_INDEX[upper]];
  const lower = key.toLowerCase();
  if (lower in COLOR_NAME_INDEX) return CUBE_COLORS[COLOR_NAME_INDEX[lower]];
  return unknownColor(value);
}

/**
 * Resolve a raw facelet value to a tile color. Accepts palette indices,
 * face letters, color names, and masked sentinels (-1, null, undefined,
 * "masked", "unknown") which render as MASKED_COLOR.
 */
export function resolveTileColor(value: number | string | null | undefined): string {
  if (value === null || value === undefined) return MASKED_COLOR;
  if (typeof value === "number" && (value < 0 || !Number.isInteger(value))) return MASKED_COLOR;
  if (typeof value === "string") {
    const k = value.trim().toLowerCase();
    if (k === "masked" || k === "unknown" || k === "-") return MASKED_COLOR;
  }
  return colorOf(value as number | string);
}
