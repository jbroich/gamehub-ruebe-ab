import type { FlatPoint } from "../shapes/geometries.ts";

/** The sign for danger, one meter high around its middle. */
export const boltSign: readonly FlatPoint[] = [
  [0.1, 0.5],
  [-0.28, -0.06],
  [-0.04, -0.06],
  [-0.14, -0.5],
  [0.28, 0.1],
  [0.03, 0.1],
  [0.3, 0.5],
];

/**
 * A spark as it is drawn: sharp corners, thick at one end and nothing at the
 * other. Runs upwards from the origin.
 * @param turns By how much every corner is away from the straight line.
 */
export function createArc(
  height: number,
  width: number,
  turns: readonly number[],
): FlatPoint[] {
  const step = height / turns.length;
  const left: FlatPoint[] = [];
  const right: FlatPoint[] = [];
  turns.forEach((turn, index) => {
    const y = index * step;
    const half = (width / 2) * (1 - index / turns.length);
    left.push([turn - half, y]);
    right.push([turn + half, y - step * 0.12]);
  });
  return [...left, [0, height], ...right.toReversed()];
}
