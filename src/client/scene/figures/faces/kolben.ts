import type { Drawing } from "../../ink/paint.ts";
import { palette } from "../../ink/palette.ts";
import type { FlatPoint } from "../../shapes/geometries.ts";
import {
  bothSides,
  type Expression,
  type FaceBrush,
  goldTooth,
  paintFace,
  throatColor,
} from "../face-brush.ts";

const teethColor = "#fff6dc";
const scarColor = "#c23a1a";

export function paintKolbenFace(expression: Expression): Drawing {
  return paintFace(expression, (brush) => {
    for (const side of bothSides) paintEye(brush, expression, side);
    paintBrows(brush, expression);
    // Nose
    brush.stroke([
      [-0.03, 0.02],
      [0.05, 0.16],
      [-0.04, 0.22],
    ]);
    paintMouth(brush, expression);
    brush.stroke(
      [
        [-0.6, -0.84],
        [-0.5, -0.66],
        [-0.56, -0.52],
      ],
      0.05,
      scarColor,
    );
    if (expression === "STRAINED") paintVein(brush);
  });
}

function paintEye(brush: FaceBrush, expression: Expression, side: -1 | 1) {
  const isShut = expression === "HIT" && side === -1;
  if (isShut) {
    for (const [outside, inside] of [
      [-0.2, 0],
      [0.1, 0.02],
    ] as const) {
      brush.stroke(
        [
          [side * 0.62, outside],
          [side * 0.38, (outside + inside) * 0.4],
          [side * 0.13, inside],
        ],
        0.08,
      );
    }
  } else {
    const { lid, pupil, pupilRadius } = eyes[expression];
    brush.eye(
      [
        [side * 0.64, lid[0]],
        [side * 0.12, lid[1]],
        [side * 0.16, 0.08],
        [side * 0.54, 0.06],
      ],
      0.04,
      [side * 0.34 + pupil[0], pupil[1]],
      pupilRadius,
    );
  }
  brush.stroke(
    [
      [side * 0.6, 0.13],
      [side * 0.4, 0.2],
      [side * 0.2, 0.15],
    ],
    0.045,
  );
}

const eyes: Record<
  Expression,
  {
    readonly lid: readonly [outside: number, inside: number];
    readonly pupil: FlatPoint;
    readonly pupilRadius: number;
  }
> = {
  CALM: { lid: [-0.28, -0.1], pupil: [0.05, -0.03], pupilRadius: 0.07 },
  STRAINED: { lid: [-0.2, -0.02], pupil: [0, 0.01], pupilRadius: 0.05 },
  HIT: { lid: [-0.34, -0.22], pupil: [0.02, -0.08], pupilRadius: 0.045 },
  TRIUMPHANT: { lid: [-0.24, -0.1], pupil: [0.08, -0.06], pupilRadius: 0.07 },
  SULKING: { lid: [-0.12, -0.05], pupil: [0.12, 0.02], pupilRadius: 0.065 },
};

function paintBrows(brush: FaceBrush, expression: Expression): void {
  const paintLow = (side: -1 | 1, drop: number) =>
    brush.fill([
      [side * 0.78, -0.44 + drop],
      [side * 0.08, -0.17 + drop],
      [side * 0.06, -0.34 + drop],
      [side * 0.4, -0.5 + drop],
      [side * 0.72, -0.58 + drop],
    ]);
  switch (expression) {
    case "CALM":
    case "TRIUMPHANT":
      paintLow(-1, 0);
      // The other one always asks: have you seen that?
      return brush.fill([
        [0.08, -0.24],
        [0.44, -0.62],
        [0.82, -0.56],
        [0.8, -0.42],
        [0.46, -0.46],
        [0.12, -0.1],
      ]);
    case "STRAINED":
      for (const side of bothSides) paintLow(side, 0.08);
      for (const x of [-0.05, 0.05]) {
        brush.stroke(
          [
            [x, -0.12],
            [x * 0.8, -0.26],
            [x * 1.6, -0.38],
          ],
          0.04,
        );
      }
      return;
    case "HIT":
      paintLow(-1, 0.02);
      return brush.fill([
        [0.06, -0.42],
        [0.4, -0.66],
        [0.8, -0.6],
        [0.78, -0.46],
        [0.42, -0.5],
        [0.1, -0.28],
      ]);
    case "SULKING":
      for (const side of bothSides) {
        brush.fill([
          [side * 0.76, -0.22],
          [side * 0.08, -0.12],
          [side * 0.06, -0.28],
          [side * 0.4, -0.38],
          [side * 0.74, -0.38],
        ]);
      }
  }
}

function paintMouth(brush: FaceBrush, expression: Expression): void {
  switch (expression) {
    case "CALM":
      return paintGrin(brush);
    case "STRAINED":
      return paintGrittedTeeth(brush);
    case "HIT":
      return paintOpenMouth(brush);
    case "TRIUMPHANT":
      return paintLaugh(brush);
    case "SULKING":
      return paintPout(brush);
  }
}

function paintGaps(
  brush: FaceBrush,
  places: readonly number[],
  [from, to]: readonly [from: number, to: number],
): void {
  for (const x of places) {
    brush.stroke(
      [
        [x, from],
        [x + 0.01, to],
      ],
      0.028,
    );
  }
}

function paintGrin(brush: FaceBrush): void {
  brush.fill(
    [
      [-0.5, 0.38],
      [0, 0.46],
      [0.62, 0.22],
      [0.56, 0.5],
      [0.16, 0.7],
      [-0.34, 0.62],
    ],
    palette.ink,
    0.05,
  );
  brush.fill(
    [
      [-0.42, 0.42],
      [0, 0.5],
      [0.55, 0.29],
      [0.5, 0.44],
      [0.12, 0.6],
      [-0.32, 0.55],
    ],
    teethColor,
  );
  paintGaps(brush, [-0.26, -0.1, 0.06, 0.22, 0.38], [0.4, 0.62]);
  brush.fill(
    [
      [0.08, 0.47],
      [0.2, 0.43],
      [0.19, 0.59],
      [0.09, 0.6],
    ],
    goldTooth,
    0.02,
  );
  // One tooth got lost.
  brush.fill([
    [-0.24, 0.46],
    [-0.12, 0.47],
    [-0.12, 0.6],
    [-0.22, 0.58],
  ]);
  paintCheek(brush);
}

/** The line at the corner of the mouth that the grin rises to */
function paintCheek(brush: FaceBrush): void {
  brush.stroke(
    [
      [0.66, 0.12],
      [0.74, 0.28],
      [0.68, 0.44],
    ],
    0.045,
  );
}

function paintLaugh(brush: FaceBrush): void {
  brush.fill(
    [
      [-0.56, 0.32],
      [0, 0.42],
      [0.66, 0.2],
      [0.56, 0.68],
      [0.1, 0.9],
      [-0.38, 0.78],
    ],
    throatColor,
    0.055,
  );
  brush.fill(
    [
      [-0.5, 0.36],
      [0, 0.45],
      [0.6, 0.25],
      [0.55, 0.42],
      [0.06, 0.6],
      [-0.44, 0.52],
    ],
    teethColor,
    0.03,
  );
  paintGaps(brush, [-0.3, -0.12, 0.06, 0.22, 0.4], [0.4, 0.58]);
  brush.fill(
    [
      [0.08, 0.45],
      [0.21, 0.41],
      [0.2, 0.55],
      [0.09, 0.58],
    ],
    goldTooth,
    0.02,
  );
  brush.fill([
    [-0.28, 0.41],
    [-0.13, 0.44],
    [-0.13, 0.57],
    [-0.27, 0.55],
  ]);
  // Tongue
  brush.fill(
    [
      [-0.2, 0.78],
      [0.06, 0.68],
      [0.32, 0.7],
      [0.1, 0.84],
    ],
    scarColor,
    0.02,
  );
  paintCheek(brush);
}

function paintOpenMouth(brush: FaceBrush): void {
  brush.fill(
    [
      [-0.36, 0.4],
      [0.1, 0.34],
      [0.5, 0.42],
      [0.42, 0.74],
      [0.04, 0.84],
      [-0.34, 0.7],
    ],
    throatColor,
    0.055,
  );
  brush.fill(
    [
      [-0.3, 0.43],
      [0.1, 0.38],
      [0.44, 0.45],
      [0.4, 0.56],
      [0.08, 0.5],
      [-0.28, 0.55],
    ],
    teethColor,
    0.025,
  );
  brush.fill(
    [
      [0.1, 0.38],
      [0.22, 0.4],
      [0.2, 0.52],
      [0.1, 0.51],
    ],
    goldTooth,
    0.02,
  );
  brush.fill([
    [-0.2, 0.41],
    [-0.08, 0.4],
    [-0.08, 0.54],
    [-0.19, 0.55],
  ]);
}

function paintGrittedTeeth(brush: FaceBrush): void {
  brush.fill(
    [
      [-0.54, 0.4],
      [-0.1, 0.34],
      [0.56, 0.32],
      [0.6, 0.62],
      [0.08, 0.76],
      [-0.5, 0.7],
    ],
    teethColor,
    0.06,
  );
  brush.fill(
    [
      [0.08, 0.36],
      [0.23, 0.35],
      [0.23, 0.52],
      [0.09, 0.54],
    ],
    goldTooth,
  );
  brush.fill([
    [-0.28, 0.38],
    [-0.13, 0.37],
    [-0.13, 0.54],
    [-0.27, 0.54],
  ]);
  brush.stroke(
    [
      [-0.52, 0.54],
      [0.04, 0.55],
      [0.58, 0.47],
    ],
    0.05,
  );
  paintGaps(brush, [-0.4, -0.12, 0.07, 0.24, 0.42], [0.36, 0.7]);
}

/** A lower lip that a tray would fit on */
function paintPout(brush: FaceBrush): void {
  brush.strokeEvenly(
    [
      [-0.46, 0.64],
      [-0.2, 0.46],
      [0.16, 0.44],
      [0.5, 0.58],
    ],
    0.08,
  );
  brush.fill(
    [
      [-0.22, 0.52],
      [0.02, 0.48],
      [0.28, 0.5],
      [0.22, 0.64],
      [0.02, 0.69],
      [-0.18, 0.64],
    ],
    "#a8571a",
    0.045,
  );
  // The gold tooth bites on it.
  brush.fill(
    [
      [0.06, 0.47],
      [0.18, 0.47],
      [0.17, 0.58],
      [0.08, 0.58],
    ],
    goldTooth,
    0.02,
  );
  brush.stroke(
    [
      [-0.16, 0.77],
      [0.02, 0.8],
      [0.2, 0.76],
    ],
    0.04,
  );
}

/** Swells on his temple when he loses his temper. */
function paintVein(brush: FaceBrush): void {
  brush.stroke(
    [
      [0.66, -0.9],
      [0.52, -0.8],
      [0.6, -0.7],
      [0.46, -0.6],
    ],
    0.05,
    scarColor,
  );
}
