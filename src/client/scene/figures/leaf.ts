import { BufferGeometry, Float32BufferAttribute, Vector3 } from "three";
import type { FlatPoint } from "../shapes/geometries.ts";

/** One place along a leaf, seen from the vertical axis it grows around. */
export interface LeafRow {
  /** Distance from the axis and height */
  readonly place: FlatPoint;
  readonly halfWidth: number;
  /** How far the middle is folded in, downwards and towards the axis. */
  readonly fold: FlatPoint;
}

const rowCount = 14;

/**
 * A leaf of a collar: it leaves the neck in the direction of `angle`, where 0
 * is the front, and has a fold along its middle.
 */
export function createCollarLeaf(
  angle: number,
  depth: number,
  rowAt: (progress: number) => LeafRow,
): BufferGeometry {
  const outside = new Vector3(Math.sin(angle), 0, Math.cos(angle) * depth);
  const along = new Vector3(Math.cos(angle), 0, -Math.sin(angle));
  const point = new Vector3();
  const positions: number[] = [];
  const corners: number[] = [];
  for (let row = 0; row <= rowCount; row++) {
    const { place, halfWidth, fold } = rowAt(row / rowCount);
    for (const side of [-1, 0, 1]) {
      const [sunk, pulled] = side ? [0, 0] : fold;
      point
        .copy(outside)
        .multiplyScalar(place[0] - pulled)
        .addScaledVector(along, side * halfWidth);
      point.y = place[1] - sunk;
      positions.push(...point);
    }
    if (row === rowCount) continue;
    const left = row * 3;
    for (const first of [left, left + 1]) {
      corners.push(first, first + 1, first + 3);
      corners.push(first + 3, first + 1, first + 4);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setIndex(corners);
  geometry.computeVertexNormals();
  return geometry;
}
