import type { Object3D } from "three";
import { flat } from "../ink/paint.ts";
import { addDecal, addGroup, type Position } from "../ink/parts.ts";
import { createCutout, type FlatPoint } from "../shapes/geometries.ts";

/** Cut out of paper with a few strokes, in a box that is 1 high. */
interface Letter {
  readonly width: number;
  readonly pieces: readonly (readonly FlatPoint[])[];
  /** Where the paper behind it shines through. */
  readonly hole?: readonly FlatPoint[];
}

const roundOutline: readonly FlatPoint[] = [
  [0.14, 0],
  [0.48, 0.02],
  [0.62, 0.2],
  [0.6, 0.82],
  [0.45, 1],
  [0.13, 0.98],
  [0, 0.8],
  [0.02, 0.16],
];
const roundHole: readonly FlatPoint[] = [
  [0.24, 0.22],
  [0.38, 0.22],
  [0.41, 0.72],
  [0.36, 0.8],
  [0.23, 0.78],
  [0.21, 0.3],
];
const lowered = (points: readonly FlatPoint[]) =>
  points.map(([x, y]) => [x, y * 0.8] as const);

/**
 * Only those that a sound needs. The scene brings its own letters, because it
 * must look the same on every computer, whatever fonts that has.
 */
const letters: Readonly<Record<string, Letter>> = {
  D: {
    width: 0.62,
    pieces: [
      [
        [0, 0],
        [0.4, 0.02],
        [0.62, 0.22],
        [0.6, 0.8],
        [0.38, 1],
        [0.02, 0.98],
      ],
    ],
    hole: [
      [0.22, 0.2],
      [0.34, 0.22],
      [0.41, 0.32],
      [0.39, 0.72],
      [0.33, 0.8],
      [0.22, 0.78],
    ],
  },
  O: { width: 0.62, pieces: [roundOutline], hole: roundHole },
  Ö: {
    width: 0.62,
    pieces: [
      lowered(roundOutline),
      [
        [0.08, 0.88],
        [0.24, 0.87],
        [0.25, 1.06],
        [0.07, 1.05],
      ],
      [
        [0.37, 0.87],
        [0.54, 0.88],
        [0.55, 1.05],
        [0.36, 1.06],
      ],
    ],
    hole: lowered(roundHole),
  },
  N: {
    width: 0.64,
    pieces: [
      [
        [0, 0],
        [0.21, 0.02],
        [0.2, 0.52],
        [0.42, 0],
        [0.64, 0.02],
        [0.62, 1],
        [0.42, 0.98],
        [0.43, 0.46],
        [0.22, 1],
        [0.02, 0.98],
      ],
    ],
  },
  G: {
    width: 0.62,
    pieces: [
      [
        [0.14, 0],
        [0.62, 0.02],
        [0.61, 0.56],
        [0.32, 0.55],
        [0.33, 0.37],
        [0.42, 0.37],
        [0.41, 0.2],
        [0.23, 0.22],
        [0.21, 0.74],
        [0.27, 0.8],
        [0.6, 0.79],
        [0.58, 1],
        [0.13, 0.98],
        [0, 0.8],
        [0.02, 0.17],
      ],
    ],
  },
  K: {
    width: 0.64,
    pieces: [
      [
        [0, 0.02],
        [0.21, 0],
        [0.2, 0.32],
        [0.27, 0.42],
        [0.41, 0],
        [0.64, 0.02],
        [0.43, 0.56],
        [0.62, 1],
        [0.39, 0.98],
        [0.21, 0.6],
        [0.22, 0.98],
        [0.01, 1],
      ],
    ],
  },
  L: {
    width: 0.55,
    pieces: [
      [
        [0, 0],
        [0.55, 0.02],
        [0.54, 0.22],
        [0.22, 0.2],
        [0.21, 1],
        [0.01, 0.98],
      ],
    ],
  },
  R: {
    width: 0.62,
    pieces: [
      [
        [0, 0.02],
        [0.21, 0],
        [0.2, 0.34],
        [0.27, 0.35],
        [0.4, 0],
        [0.62, 0.02],
        [0.47, 0.4],
        [0.6, 0.54],
        [0.6, 0.84],
        [0.44, 1],
        [0.01, 0.98],
      ],
    ],
    hole: [
      [0.21, 0.54],
      [0.36, 0.55],
      [0.4, 0.62],
      [0.39, 0.76],
      [0.35, 0.81],
      [0.21, 0.79],
    ],
  },
  U: {
    width: 0.62,
    pieces: [
      [
        [0.02, 1],
        [0, 0.2],
        [0.14, 0],
        [0.47, 0.02],
        [0.62, 0.18],
        [0.6, 0.98],
        [0.4, 1],
        [0.41, 0.26],
        [0.36, 0.2],
        [0.25, 0.19],
        [0.21, 0.27],
        [0.22, 0.98],
      ],
    ],
  },
  T: {
    width: 0.6,
    pieces: [
      [
        [0.2, 0],
        [0.41, 0.02],
        [0.4, 0.79],
        [0.6, 0.8],
        [0.59, 1],
        [0, 0.98],
        [0.01, 0.79],
        [0.2, 0.8],
      ],
    ],
  },
  "!": {
    width: 0.26,
    pieces: [
      [
        [0.05, 0.32],
        [0.21, 0.33],
        [0.26, 1],
        [0, 0.98],
      ],
      [
        [0.03, 0],
        [0.22, 0.02],
        [0.21, 0.21],
        [0.04, 0.2],
      ],
    ],
  },
};

const letterGap = 0.09;

/** Writes a word around `center`, flat like everything on paper. */
export function addWord(
  parent: Object3D,
  word: string,
  { size, color, paper }: { size: number; color: string; paper: string },
  center: Position,
): void {
  const shapes = [...word].map((sign) => {
    const letter = letters[sign];
    if (!letter) throw new Error(`Nobody has cut out the letter ${sign}`);
    return letter;
  });
  const gaps = letterGap * (shapes.length - 1);
  const length = shapes.reduce((sum, { width }) => sum + width, gaps);
  const line = addGroup(parent, center);
  let left = -length / 2;
  shapes.forEach(({ width, pieces, hole }, index) => {
    // Nobody glues letters down in a perfectly straight line.
    const jump = index % 2 ? 0.05 : -0.03;
    const letter = addGroup(line, [left * size, (jump - 0.5) * size, 0]);
    letter.rotation.z = index % 2 ? -0.04 : 0.05;
    letter.scale.setScalar(size);
    for (const piece of pieces) {
      addDecal(letter, createCutout(piece), flat(color));
    }
    if (hole) addDecal(letter, createCutout(hole), flat(paper), [0, 0, 0.012]);
    left += width + letterGap;
  });
}
