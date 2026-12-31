// What every barrel wears, so that nobody has to guess. Each sign has a shape of
// its own as well, because not everybody can tell green from red.

import type { Verdict } from "../../../shared/minigames/barrel-stack.ts";

type Point = readonly [x: number, y: number];
type Outline = readonly Point[];

export interface Sign {
  readonly color: string;
  /** What it means, for the one somebody points at. */
  readonly word: string;
  /** Around the origin, about 1 in each direction. Upwards is positive. */
  readonly plate: Outline;
  /** What is painted on it. */
  readonly marks: readonly Outline[];
}

const disc: Outline = Array.from({ length: 28 }, (_, corner) => {
  const angle = (corner / 28) * 2 * Math.PI;
  return [Math.cos(angle), Math.sin(angle)] as const;
});

/** A bar through the middle, one of the two of a cross. */
function createBar(slope: 1 | -1): Outline {
  const [reach, half] = [0.62, 0.17];
  return [
    [-reach - half, slope * (-reach + half)],
    [-reach + half, slope * (-reach - half)],
    [reach + half, slope * (reach - half)],
    [reach - half, slope * (reach + half)],
  ];
}

export const signs: Readonly<Record<Verdict, Sign>> = {
  HOLDS: {
    color: "#5fd13a",
    word: "Hält",
    plate: disc,
    marks: [
      [
        [-0.72, 0],
        [-0.46, 0.27],
        [-0.17, -0.03],
        [0.42, 0.62],
        [0.7, 0.36],
        [-0.17, -0.6],
      ],
    ],
  },
  TIGHT: {
    color: "#ffd21f",
    word: "Knapp",
    plate: [
      [0, 1.2],
      [1.18, -0.86],
      [-1.18, -0.86],
    ],
    marks: [
      [
        [-0.2, 0.55],
        [0.2, 0.55],
        [0.12, -0.22],
        [-0.12, -0.22],
      ],
      [
        [-0.17, -0.36],
        [0.17, -0.36],
        [0.17, -0.68],
        [-0.17, -0.68],
      ],
    ],
  },
  FALLS: {
    color: "#ff3b1f",
    word: "Kippt!",
    plate: [
      [-0.95, -0.95],
      [0.95, -0.95],
      [0.95, 0.95],
      [-0.95, 0.95],
    ],
    marks: [createBar(1), createBar(-1)],
  },
};

/** Points to the right, and shows where everything would go. */
export const arrow: Outline = [
  [-1, 0.32],
  [0.1, 0.32],
  [0.1, 0.85],
  [1, 0],
  [0.1, -0.85],
  [0.1, -0.32],
  [-1, -0.32],
];
