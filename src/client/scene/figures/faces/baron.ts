import type { Drawing } from "../../ink/paint.ts";
import { palette } from "../../ink/palette.ts";
import {
  bothSides,
  type Expression,
  type FaceBrush,
  goldTooth,
  paintFace,
} from "../face-brush.ts";

const lidColor = "#4a2560";

/** How low the heavy lids hang. They only open for a moment. */
const lids: Record<Expression, number> = {
  CALM: -0.1,
  STRAINED: -0.05,
  HIT: -0.24,
  TRIUMPHANT: -0.07,
  SULKING: -0.02,
};

export function paintBaronFace(expression: Expression): Drawing {
  return paintFace(expression, (brush) => {
    for (const side of bothSides) {
      paintEye(brush, expression, side);
      // Moustache
      brush.stroke(
        [
          [side * 0.02, 0.46],
          [side * 0.24, 0.42],
          [side * 0.46, 0.52],
          [side * 0.58, expression === "SULKING" ? 0.6 : 0.44],
        ],
        0.075,
      );
    }
    paintBrows(brush, expression);
    paintMouth(brush, expression);
  });
}

function paintEye(brush: FaceBrush, expression: Expression, side: -1 | 1) {
  const lid = lids[expression];
  brush.eye(
    [
      [side * 0.66, lid],
      [side * 0.13, lid + 0.03],
      [side * 0.16, 0.1],
      [side * 0.36, 0.18],
      [side * 0.58, 0.1],
    ],
    0.035,
    expression === "SULKING"
      ? [side * 0.34 - 0.1, 0.1]
      : [side * 0.34 + 0.06, 0.02],
    expression === "HIT" ? 0.06 : 0.085,
  );
  brush.fill(
    [
      [side * 0.76, lid - 0.04],
      [side * 0.7, lid - 0.22],
      [side * 0.36, lid - 0.28],
      [side * 0.1, lid - 0.12],
      [side * 0.1, lid + 0.04],
    ],
    lidColor,
    0.035,
  );
  // Two bags under each eye
  brush.stroke(
    [
      [side * 0.6, 0.18],
      [side * 0.38, 0.28],
      [side * 0.16, 0.2],
    ],
    0.045,
  );
  brush.stroke(
    [
      [side * 0.62, 0.26],
      [side * 0.4, 0.36],
      [side * 0.22, 0.3],
    ],
    0.03,
  );
}

function paintBrows(brush: FaceBrush, expression: Expression): void {
  if (expression === "STRAINED") {
    // For once, both of them work.
    for (const side of bothSides) {
      brush.stroke(
        [
          [side * 0.76, -0.56],
          [side * 0.42, -0.5],
          [side * 0.1, -0.3],
        ],
        0.1,
      );
    }
    brush.stroke([
      [-0.04, -0.22],
      [-0.06, -0.34],
      [-0.03, -0.44],
    ]);
    return;
  }
  if (expression === "SULKING") {
    for (const side of bothSides) {
      brush.stroke(
        [
          [side * 0.74, -0.36],
          [side * 0.44, -0.5],
          [side * 0.12, -0.46],
        ],
        0.085,
      );
    }
    return;
  }
  // One of them is raised.
  brush.stroke(
    [
      [-0.74, -0.5],
      [-0.44, -0.6],
      [-0.14, -0.44],
    ],
    0.085,
  );
  brush.stroke(
    [
      [0.12, -0.52],
      [0.44, -0.76],
      [0.76, -0.58],
    ],
    0.085,
  );
}

function paintMouth(brush: FaceBrush, expression: Expression): void {
  switch (expression) {
    case "HIT":
      brush.dot([0.02, 0.72], 0.17, palette.ink, 0.15);
      brush.fill(
        [
          [-0.1, 0.62],
          [0.14, 0.62],
          [0.12, 0.68],
          [-0.08, 0.68],
        ],
        palette.bone,
      );
      break;
    case "STRAINED":
      brush.fill(
        [
          [-0.24, 0.62],
          [0.36, 0.56],
          [0.38, 0.7],
          [-0.2, 0.77],
        ],
        palette.bone,
        0.045,
      );
      paintGoldTooth(brush);
      for (const x of [-0.1, 0.05, 0.18]) {
        brush.stroke(
          [
            [x, 0.6],
            [x + 0.01, 0.76],
          ],
          0.025,
        );
      }
      break;
    case "TRIUMPHANT":
      brush.fill(
        [
          [-0.3, 0.6],
          [0.06, 0.64],
          [0.48, 0.5],
          [0.36, 0.72],
          [0.06, 0.82],
          [-0.18, 0.76],
        ],
        palette.ink,
        0.04,
      );
      brush.fill(
        [
          [-0.2, 0.64],
          [0.06, 0.67],
          [0.36, 0.58],
          [0.28, 0.69],
          [0.04, 0.75],
          [-0.12, 0.72],
        ],
        palette.bone,
      );
      paintGoldTooth(brush);
      break;
    case "SULKING":
      brush.strokeEvenly(
        [
          [-0.3, 0.8],
          [0.02, 0.68],
          [0.36, 0.76],
        ],
        0.06,
      );
      break;
    case "CALM":
      brush.strokeEvenly(
        [
          [-0.28, 0.68],
          [0.04, 0.7],
          [0.42, 0.58],
        ],
        0.06,
      );
      paintGoldTooth(brush);
  }
}

function paintGoldTooth(brush: FaceBrush): void {
  brush.fill(
    [
      [0.18, 0.64],
      [0.3, 0.61],
      [0.29, 0.7],
      [0.19, 0.72],
    ],
    goldTooth,
    0.02,
  );
}
