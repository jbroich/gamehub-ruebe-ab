import type { Drawing } from "../../ink/paint.ts";
import { palette } from "../../ink/palette.ts";
import {
  bothSides,
  type Expression,
  type FaceBrush,
  goldTooth,
  paintFace,
  throatColor,
} from "../face-brush.ts";

const scarColor = "#ffb39a";

export function paintZunderFace(expression: Expression): Drawing {
  return paintFace(expression, (brush) => {
    for (const side of bothSides) paintEye(brush, expression, side);
    paintScar(brush);
    paintMouth(brush, expression);
    // Chin
    brush.stroke(
      [
        [-0.2, 0.8],
        [0, 0.86],
        [0.18, 0.8],
      ],
      0.035,
    );
  });
}

function paintEye(brush: FaceBrush, expression: Expression, side: -1 | 1) {
  // The eye with the scar gets hit more often than the other one.
  const isClosed = expression === "HIT" && side === 1;
  const isWide = expression === "HIT" && side === -1;
  const isTired = expression === "SULKING";
  const isNarrow = expression === "STRAINED";
  // The brow moves less than the eye, so it always stays heavy.
  const raise = isWide ? 0.12 : isTired ? -0.1 : isNarrow ? -0.05 : 0;
  if (isClosed) {
    brush.stroke(
      [
        [0.64, -0.24],
        [0.38, -0.06],
        [0.14, 0],
      ],
      0.085,
    );
    brush.stroke(
      [
        [0.62, 0.08],
        [0.38, 0.03],
        [0.14, 0],
      ],
      0.07,
    );
  } else {
    brush.eye(
      [
        [side * 0.66, isTired || isNarrow ? -0.2 : isWide ? -0.4 : -0.33],
        [side * 0.14, isWide ? -0.16 : isTired ? 0 : -0.04],
        [side * 0.2, 0.12],
        [side * 0.52, isNarrow ? 0.03 : 0.06],
      ],
      0.035,
      isTired
        ? [side * 0.32 - 0.08, 0.08]
        : [
            side * 0.32 + (expression === "TRIUMPHANT" ? 0.04 : 0),
            isWide ? -0.06 : 0.02,
          ],
      isWide ? 0.05 : 0.075,
    );
  }
  // Brow
  brush.fill([
    [side * 0.8, -0.5 - raise],
    [side * 0.1, -0.1 - raise * 0.7],
    [side * 0.08, -0.3 - raise * 0.7],
    [side * 0.3, -0.36 - raise],
    [side * 0.7, -0.66 - raise],
  ]);
  // Bags under the eyes, and the wrinkle between them
  brush.stroke(
    [
      [side * 0.6, 0.12],
      [side * 0.42, 0.2],
      [side * 0.22, 0.17],
    ],
    0.045,
  );
  brush.stroke([
    [side * 0.1, -0.1],
    [side * 0.05, 0.04],
    [side * 0.08, 0.16],
  ]);
}

/** A scar with two stitches, interrupted by the eye. */
function paintScar(brush: FaceBrush): void {
  brush.stroke(
    [
      [0.62, -0.98],
      [0.5, -0.62],
      [0.5, -0.42],
    ],
    0.075,
    scarColor,
  );
  brush.stroke(
    [
      [0.46, 0.08],
      [0.52, 0.2],
      [0.66, 0.34],
    ],
    0.075,
    scarColor,
  );
  for (const [x, y] of [
    [0.54, -0.74],
    [0.56, 0.24],
  ] as const) {
    brush.stroke(
      [
        [x - 0.13, y + 0.03],
        [x + 0.13, y - 0.04],
      ],
      0.035,
    );
  }
}

function paintMouth(brush: FaceBrush, expression: Expression): void {
  switch (expression) {
    case "CALM":
      return paintGrin(brush);
    case "TRIUMPHANT":
      return paintRoar(brush);
    case "STRAINED":
      return paintGrittedTeeth(brush);
    case "HIT":
      return paintCrookedMouth(brush);
    case "SULKING":
      return paintPout(brush);
  }
}

function paintGrin(brush: FaceBrush): void {
  brush.fill(
    [
      [-0.5, 0.5],
      [-0.1, 0.44],
      [0.56, 0.2],
      [0.52, 0.42],
      [0.1, 0.64],
      [-0.34, 0.64],
    ],
    palette.ink,
    0.04,
  );
  const teeth = [
    { left: -0.34, right: -0.12, color: palette.bone },
    { left: -0.1, right: 0.1, color: palette.bone },
    { left: 0.12, right: 0.3, color: goldTooth },
    { left: 0.32, right: 0.48, color: palette.bone },
  ];
  // The grin rises to one side.
  const middleAt = (x: number) => 0.54 - (x + 0.34) * 0.22;
  for (const { left, right, color } of teeth) {
    brush.fill(
      [
        [left, middleAt(left) - 0.07],
        [right, middleAt(right) - 0.08],
        [right, middleAt(right) + 0.07],
        [left, middleAt(left) + 0.07],
      ],
      color,
    );
  }
  brush.stroke(
    [
      [0.56, 0.12],
      [0.66, 0.28],
      [0.6, 0.46],
    ],
    0.045,
  );
  brush.stroke(
    [
      [-0.56, 0.42],
      [-0.6, 0.54],
      [-0.52, 0.66],
    ],
    0.04,
  );
}

function paintRoar(brush: FaceBrush): void {
  brush.fill(
    [
      [-0.5, 0.36],
      [0, 0.3],
      [0.54, 0.22],
      [0.4, 0.74],
      [0, 0.86],
      [-0.36, 0.74],
    ],
    throatColor,
    0.05,
  );
  brush.fill(
    [
      [-0.46, 0.37],
      [0.5, 0.24],
      [0.44, 0.4],
      [-0.4, 0.5],
    ],
    palette.bone,
    0.025,
  );
  // The gold tooth stays the same one, whatever the mouth does.
  brush.fill(
    [
      [0.17, 0.33],
      [0.33, 0.29],
      [0.33, 0.42],
      [0.17, 0.44],
    ],
    goldTooth,
  );
  for (const x of [-0.24, -0.04, 0.16, 0.34]) {
    brush.stroke(
      [
        [x, 0.3],
        [x + 0.01, 0.5],
      ],
      0.025,
    );
  }
  brush.fill(
    [
      [-0.28, 0.76],
      [0.3, 0.74],
      [0.24, 0.62],
      [-0.2, 0.64],
    ],
    palette.bone,
    0.02,
  );
}

function paintGrittedTeeth(brush: FaceBrush): void {
  brush.fill(
    [
      [-0.5, 0.42],
      [0, 0.36],
      [0.54, 0.3],
      [0.5, 0.58],
      [0.06, 0.7],
      [-0.4, 0.66],
    ],
    palette.bone,
    0.055,
  );
  brush.fill(
    [
      [0.16, 0.37],
      [0.32, 0.35],
      [0.32, 0.48],
      [0.16, 0.51],
    ],
    goldTooth,
  );
  brush.stroke(
    [
      [-0.48, 0.54],
      [0.04, 0.53],
      [0.54, 0.43],
    ],
    0.045,
  );
  for (const x of [-0.3, -0.14, 0.02, 0.17, 0.33]) {
    brush.stroke(
      [
        [x, 0.4 - x * 0.1],
        [x + 0.01, 0.67 - x * 0.12],
      ],
      0.028,
    );
  }
}

function paintCrookedMouth(brush: FaceBrush): void {
  brush.fill(
    [
      [-0.36, 0.34],
      [0.1, 0.42],
      [0.42, 0.34],
      [0.34, 0.62],
      [0, 0.74],
      [-0.4, 0.62],
    ],
    throatColor,
    0.05,
  );
  brush.fill(
    [
      [-0.3, 0.37],
      [0.08, 0.44],
      [0.02, 0.53],
      [-0.28, 0.48],
    ],
    palette.bone,
    0.022,
  );
  brush.fill(
    [
      [0.14, 0.44],
      [0.3, 0.4],
      [0.28, 0.5],
      [0.16, 0.54],
    ],
    goldTooth,
    0.022,
  );
}

function paintPout(brush: FaceBrush): void {
  brush.strokeEvenly(
    [
      [-0.44, 0.62],
      [-0.16, 0.46],
      [0.16, 0.44],
      [0.48, 0.56],
    ],
    0.08,
  );
  brush.stroke(
    [
      [-0.2, 0.6],
      [0.02, 0.56],
      [0.24, 0.58],
    ],
    0.06,
  );
  // The gold tooth bites on the lip.
  brush.fill(
    [
      [0.12, 0.47],
      [0.26, 0.48],
      [0.24, 0.58],
      [0.14, 0.57],
    ],
    goldTooth,
    0.02,
  );
  for (const side of bothSides) {
    brush.stroke(
      [
        [side * 0.52 + 0.02, 0.5],
        [side * 0.58 + 0.02, 0.62],
        [side * 0.5 + 0.02, 0.74],
      ],
      0.04,
    );
  }
}
