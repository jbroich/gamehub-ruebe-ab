import { BufferGeometry, Float32BufferAttribute } from "three";

/** One closed piece of cloth: every row is a loop of points around it. */
function closeRows(
  rows: readonly (readonly number[])[],
  isEndless: boolean,
): BufferGeometry {
  const around = (rows[0]?.length ?? 0) / 3;
  const corners: number[] = [];
  const last = isEndless ? rows.length : rows.length - 1;
  for (let row = 0; row < last; row++) {
    const next = (row + 1) % rows.length;
    for (let point = 0; point < around; point++) {
      const beside = (point + 1) % around;
      const [a, b] = [row * around + point, row * around + beside];
      const [c, d] = [next * around + point, next * around + beside];
      corners.push(a, c, b, b, c, d);
    }
  }
  if (!isEndless) {
    const end = (rows.length - 1) * around;
    for (let point = 1; point < around - 1; point++) {
      corners.push(0, point, point + 1);
      corners.push(end, end + point + 1, end + point);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(rows.flat(), 3));
  geometry.setIndex(corners);
  geometry.computeVertexNormals();
  return geometry;
}

export interface WrapShape {
  readonly radius: number;
  /** Compared to its width. */
  readonly depth: number;
  /** How much higher it lies on one side than on the opposite one. */
  readonly slant: number;
  /** The angle at which it lies highest. */
  readonly highestAt: number;
  /** How far it hangs down in front. */
  readonly sag: number;
  readonly halfHeight: number;
  readonly thickness: number;
  /** Shifts all of its folds, so that no two turns are the same. */
  readonly shift: number;
}

const wrapColumns = 44;
const wrapSides = 14;

/**
 * One turn of a scarf around a neck. It is higher than thick, no two places of
 * it are the same, and its folds run askew, or it would look like a tire.
 */
export function createWrap(shape: WrapShape): BufferGeometry {
  const { radius, depth, slant, highestAt, sag, shift } = shape;
  const rows = Array.from({ length: wrapColumns }, (_, column) => {
    const angle = (column / wrapColumns) * Math.PI * 2;
    const front = Math.max(0, Math.cos(angle)) ** 2;
    const middle =
      slant * Math.cos(angle - highestAt) -
      sag * front +
      0.018 * Math.sin(angle * 3 + shift);
    const halfHeight =
      shape.halfHeight *
      (1 + 0.16 * Math.sin(angle * 2 + shift) + 0.14 * front);
    const thickness =
      shape.thickness * (1 + 0.2 * Math.sin(angle * 3 - shift) + 0.3 * front);
    return Array.from({ length: wrapSides }, (_, side) => {
      const turn = (side / wrapSides) * Math.PI * 2;
      const [out, up] = [Math.cos(turn), Math.sin(turn)];
      const fold =
        out > 0 ? 0.026 * out * Math.sin(up * 6 + angle * 2 + shift) : 0;
      const distance =
        radius + thickness * (0.8 + out) + fold - up * halfHeight * 0.28;
      return [
        Math.sin(angle) * distance,
        middle + up * halfHeight,
        Math.cos(angle) * distance * depth,
      ];
    }).flat();
  });
  return closeRows(rows, true);
}

export interface StripShape {
  /** Down from the joint that it hangs on. */
  readonly from: number;
  readonly to: number;
  readonly widthAt: (down: number) => number;
  readonly thickness: number;
}

const stripColumns = 6;

/** A piece of a scarf that hangs down, with folds along its length. */
export function createStrip(
  { from, to, widthAt, thickness }: StripShape,
  rowCount = 3,
): BufferGeometry {
  const rows = Array.from({ length: rowCount + 1 }, (_, row) => {
    const down = from + ((to - from) * row) / rowCount;
    const width = widthAt(down);
    const pointAt = (column: number, side: -1 | 1) => {
      const across = column / stripColumns - 0.5;
      const isEdge = column === 0 || column === stripColumns;
      const fold = 0.028 * Math.cos(across * Math.PI * 3.4);
      const half = isEdge ? thickness * 0.22 : thickness / 2;
      return [across * width, -down, fold + side * half];
    };
    const front = Array.from({ length: stripColumns + 1 }, (_, column) =>
      pointAt(column, 1),
    );
    const back = Array.from({ length: stripColumns + 1 }, (_, column) =>
      pointAt(stripColumns - column, -1),
    );
    return [...front, ...back].flat();
  });
  return closeRows(rows, false);
}
