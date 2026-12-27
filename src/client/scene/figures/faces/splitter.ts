import type { Drawing } from "../../ink/paint.ts";
import { palette } from "../../ink/palette.ts";
import type { FlatPoint } from "../../shapes/geometries.ts";
import {
  type Expression,
  eyeColor,
  type FaceBrush,
  goldTooth,
  paintFace,
  throatColor,
} from "../face-brush.ts";

const lidColor = "#9fbf52";

export function paintSplitterFace(expression: Expression): Drawing {
  return paintFace(expression, (brush) => {
    paintLargeEye(brush, expression);
    paintSmallEye(brush, expression);
    paintBrows(brush, expression);
    paintMouth(brush, expression);
  });
}

/** This eye is always wide open, or as far as it still can. */
function paintLargeEye(brush: FaceBrush, expression: Expression): void {
  brush.dot([-0.38, -0.18], 0.34, palette.ink, 0.36);
  brush.dot([-0.38, -0.18], 0.29, eyeColor, 0.31);
  if (expression === "HIT") brush.dot([-0.44, -0.26], 0.04);
  else if (expression === "SULKING") brush.dot([-0.26, -0.02], 0.065);
  else brush.dot([-0.32, -0.14], 0.065);
  if (expression === "SULKING" || expression === "STRAINED") {
    const slope = expression === "STRAINED" ? 0.1 : -0.04;
    brush.fill(
      [
        [-0.7, -0.2 - slope],
        [-0.07, -0.2 + slope],
        [-0.12, -0.38],
        [-0.38, -0.5],
        [-0.63, -0.4],
      ],
      lidColor,
      0.045,
    );
  }
  brush.stroke([
    [-0.72, -0.02],
    [-0.5, 0.24],
    [-0.14, 0.16],
  ]);
}

/** This one is half closed. */
function paintSmallEye(brush: FaceBrush, expression: Expression): void {
  if (expression === "HIT") {
    brush.stroke(
      [
        [0.7, -0.3],
        [0.42, -0.16],
        [0.16, -0.12],
      ],
      0.075,
    );
    brush.stroke(
      [
        [0.68, -0.02],
        [0.42, -0.09],
        [0.16, -0.12],
      ],
      0.065,
    );
  } else {
    const isOpen = expression === "TRIUMPHANT";
    brush.eye(
      [
        [0.12, isOpen ? -0.24 : -0.2],
        [0.72, isOpen ? -0.36 : -0.3],
        [0.66, isOpen ? -0.02 : -0.06],
        [0.2, isOpen ? 0.02 : -0.02],
      ],
      0.04,
      expression === "SULKING" ? [0.34, -0.06] : [0.38, -0.14],
      0.06,
    );
  }
  brush.stroke(
    [
      [0.2, 0.06],
      [0.44, 0.1],
      [0.68, 0.02],
    ],
    0.045,
  );
}

function paintBrows(brush: FaceBrush, expression: Expression): void {
  brush.fill([
    [0.06, -0.32],
    [0.8, -0.52],
    [0.78, -0.28],
    [0.1, -0.17],
  ]);
  if (expression === "STRAINED") {
    brush.fill([
      [-0.82, -0.62],
      [-0.74, -0.78],
      [-0.06, -0.42],
      [-0.08, -0.26],
    ]);
  } else {
    brush.fill([
      [-0.8, -0.66],
      [-0.3, -0.74],
      [-0.06, -0.5],
      [-0.3, -0.58],
      [-0.74, -0.54],
    ]);
  }
}

interface Tooth {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly slope: number;
  readonly color?: string;
}

const upperTeeth: readonly Tooth[] = [
  { x: -0.62, y: 0.3, width: 0.16, height: 0.16, slope: 0.04 },
  { x: -0.42, y: 0.38, width: 0.16, height: 0.2, slope: 0.04 },
  { x: -0.2, y: 0.41, width: 0.17, height: 0.13, slope: 0.04 },
  {
    x: 0.2,
    y: 0.41,
    width: 0.16,
    height: 0.22,
    slope: -0.05,
    color: goldTooth,
  },
  { x: 0.4, y: 0.34, width: 0.15, height: 0.16, slope: -0.05 },
  { x: 0.58, y: 0.26, width: 0.11, height: 0.14, slope: -0.05 },
];

const lowerTeeth: readonly FlatPoint[] = [
  [-0.4, 0.62],
  [-0.16, 0.7],
  [0.12, 0.7],
  [0.34, 0.62],
];

/** Teeth that a long life on the street has left him, with a gap between. */
function paintUpperTeeth(
  brush: FaceBrush,
  teeth: readonly Tooth[],
  longer = 1,
): void {
  for (const { x, y, width, height, slope, color } of teeth) {
    brush.fill(
      [
        [x, y],
        [x + width * 0.92, y + slope],
        [x + width * 0.8, y + height * longer],
        [x + width * 0.12, y + height * 0.9 * longer],
      ],
      color ?? palette.bone,
    );
  }
}

function paintLowerTeeth(brush: FaceBrush, drop: number, height: number): void {
  for (const [x, y] of lowerTeeth) {
    brush.fill(
      [
        [x, y + drop],
        [x + 0.15, y + drop],
        [x + 0.13, y + drop - height],
        [x + 0.03, y + drop - height * 1.2],
      ],
      palette.bone,
    );
  }
}

function paintMouth(brush: FaceBrush, expression: Expression): void {
  switch (expression) {
    case "CALM":
    case "STRAINED": {
      brush.fill(
        [
          [-0.74, 0.2],
          [-0.3, 0.36],
          [0.2, 0.36],
          [0.78, 0.12],
          [0.62, 0.56],
          [0.16, 0.78],
          [-0.34, 0.72],
          [-0.62, 0.5],
        ],
        palette.ink,
        0.04,
      );
      // Clenched, the rows of teeth meet in the middle.
      const isClenched = expression === "STRAINED";
      paintUpperTeeth(brush, upperTeeth, isClenched ? 1.15 : 1);
      paintLowerTeeth(brush, 0, isClenched ? 0.15 : 0.1);
      break;
    }
    case "TRIUMPHANT":
      brush.fill(
        [
          [-0.8, 0.14],
          [-0.3, 0.34],
          [0.2, 0.34],
          [0.84, 0.04],
          [0.7, 0.58],
          [0.2, 0.92],
          [-0.36, 0.86],
          [-0.68, 0.54],
        ],
        throatColor,
        0.06,
      );
      paintUpperTeeth(brush, upperTeeth);
      paintLowerTeeth(brush, 0.13, 0.12);
      break;
    case "HIT":
      brush.fill(
        [
          [-0.5, 0.34],
          [-0.1, 0.28],
          [0.44, 0.36],
          [0.5, 0.6],
          [0.12, 0.82],
          [-0.36, 0.74],
        ],
        throatColor,
        0.06,
      );
      paintUpperTeeth(brush, [
        { x: -0.36, y: 0.35, width: 0.15, height: 0.14, slope: -0.02 },
        {
          x: 0.14,
          y: 0.36,
          width: 0.16,
          height: 0.2,
          slope: 0.02,
          color: goldTooth,
        },
      ]);
      paintLowerTeeth(brush, 0.02, 0.09);
      break;
    case "SULKING":
      // The teeth bite each other along a crooked line.
      brush.fill(
        [
          [-0.6, 0.62],
          [-0.34, 0.42],
          [0.1, 0.36],
          [0.5, 0.42],
          [0.68, 0.58],
          [0.44, 0.6],
          [0.1, 0.56],
          [-0.3, 0.6],
        ],
        palette.ink,
        0.04,
      );
      paintUpperTeeth(brush, [
        { x: -0.34, y: 0.45, width: 0.15, height: 0.1, slope: -0.02 },
        { x: -0.14, y: 0.41, width: 0.15, height: 0.12, slope: -0.02 },
        {
          x: 0.12,
          y: 0.4,
          width: 0.15,
          height: 0.22,
          slope: 0.02,
          color: goldTooth,
        },
        { x: 0.32, y: 0.43, width: 0.14, height: 0.11, slope: 0.03 },
      ]);
      brush.stroke(
        [
          [-0.24, 0.72],
          [0.04, 0.68],
          [0.32, 0.72],
        ],
        0.045,
      );
      break;
  }
}
