/** From where something is to where it is still shown, in meters. */
export interface Offset {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export const noOffset: Offset = { x: 0, y: 0, z: 0 };

/** After this time, only a third of a correction is still visible. */
const correctionMs = 100;
/** In meters per second. A bit faster than a shove, the most common reason. */
const fastestCorrection = 12;
/** Below a millimeter, nothing is left to correct. */
const smallestCorrection = 0.001;

/** Lets a pawn glide to where it really is. */
export function settleOffset({ x, y, z }: Offset, elapsedMs: number): Offset {
  const distance = Math.hypot(x, y, z);
  if (distance < smallestCorrection) return noOffset;
  const reach = (fastestCorrection * elapsedMs) / 1000;
  const share = Math.max(
    1 - reach / distance,
    Math.exp(-elapsedMs / correctionMs),
  );
  return { x: x * share, y: y * share, z: z * share };
}

export function offsetBetween(shown: Offset, actual: Offset): Offset {
  return {
    x: shown.x - actual.x,
    y: shown.y - actual.y,
    z: shown.z - actual.z,
  };
}
