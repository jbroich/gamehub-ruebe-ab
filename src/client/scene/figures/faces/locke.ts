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

const glassColor = "#cfe3dc";
const browColor = "#8f8a78";
const lipColor = "#a3271f";
const scarColor = "#b5645a";

/** How far a blow moves her glasses, one side up and the other one down. */
function slipOf(expression: Expression, side: -1 | 1): number {
  return expression === "HIT" ? side * 0.07 : 0;
}

export function paintLockeFace(expression: Expression): Drawing {
  return paintFace(expression, (brush) => {
    for (const side of bothSides) {
      const slip = slipOf(expression, side);
      brush.dot([side * 0.36, slip - 0.06], 0.285, palette.ink, 0.235);
      brush.dot([side * 0.36, slip - 0.06], 0.228, glassColor, 0.178);
      paintEye(brush, expression, side);
      paintWrinkles(brush, side);
    }
    // The bridge of the glasses, and the nose below it
    brush.strokeEvenly(
      [
        [-0.1, -0.08 + slipOf(expression, -1)],
        [0, -0.13],
        [0.1, -0.08 + slipOf(expression, 1)],
      ],
      0.05,
    );
    brush.stroke(
      [
        [-0.05, 0.12],
        [0, 0.22],
        [0.07, 0.17],
      ],
      0.045,
    );
    paintMouth(brush, expression);
    paintScar(brush);
    // A wart
    brush.dot([-0.42, 0.62], 0.035);
  });
}

/** The upper lids, from the outside to the inside, and what the brows do. */
const looks: Record<
  Expression,
  {
    readonly lid: readonly [outside: number, inside: number];
    readonly pupil: FlatPoint;
    readonly pupilRadius: number;
    /** How much higher the brow is than usual, outside and inside. */
    readonly brow: readonly [outside: number, inside: number];
  }
> = {
  CALM: {
    lid: [-0.16, -0.06],
    pupil: [0, -0.03],
    pupilRadius: 0.062,
    brow: [0, 0],
  },
  STRAINED: {
    lid: [-0.12, -0.02],
    pupil: [0, 0],
    pupilRadius: 0.055,
    brow: [-0.04, -0.07],
  },
  HIT: {
    lid: [-0.2, -0.17],
    pupil: [0, -0.06],
    pupilRadius: 0.042,
    brow: [0.08, 0.1],
  },
  TRIUMPHANT: {
    lid: [-0.14, -0.08],
    pupil: [0.03, -0.03],
    pupilRadius: 0.062,
    brow: [0.02, 0],
  },
  SULKING: {
    lid: [-0.08, -0.06],
    pupil: [-0.13, 0],
    pupilRadius: 0.06,
    brow: [-0.05, 0.05],
  },
};

function paintEye(brush: FaceBrush, expression: Expression, side: -1 | 1) {
  const { lid, pupil, pupilRadius, brow } = looks[expression];
  const slip = slipOf(expression, side);
  brush.eye(
    [
      [side * 0.57, lid[0]],
      [side * 0.16, lid[1]],
      [side * 0.18, 0.03],
      [side * 0.5, 0.05],
    ],
    0.025,
    // Both pupils look the same way, not both to the outside.
    [side * 0.33 + pupil[0], pupil[1]],
    pupilRadius,
  );
  // One brow rises on its own when she is pleased with herself.
  const isRaised = expression === "TRIUMPHANT" && side === 1;
  const [outside, inside] = isRaised ? [0.12, 0.1] : brow;
  const lift = Math.max(0, -slip);
  brush.fill(
    [
      [side * 0.72, -0.3 - outside - lift],
      [side * 0.1, -0.12 - inside - lift],
      [side * 0.1, -0.24 - inside - lift],
      [side * 0.4, -0.4 - (outside + inside) / 2 - lift],
      [side * 0.7, -0.42 - outside - lift],
    ],
    browColor,
    // On the board, grey brows would get lost without a firm outline.
    0.05,
  );
}

function paintWrinkles(brush: FaceBrush, side: -1 | 1): void {
  brush.stroke(
    [
      [side * 0.62, 0.2],
      [side * 0.42, 0.27],
      [side * 0.2, 0.22],
    ],
    0.04,
  );
  brush.stroke(
    [
      [side * 0.6, 0.31],
      [side * 0.44, 0.36],
      [side * 0.28, 0.32],
    ],
    0.03,
  );
  brush.stroke(
    [
      [side * 0.3, 0.36],
      [side * 0.42, 0.52],
      [side * 0.36, 0.74],
    ],
    0.045,
  );
}

function paintScar(brush: FaceBrush): void {
  brush.stroke(
    [
      [0.62, -0.62],
      [0.5, -0.34],
    ],
    0.05,
    scarColor,
  );
}

function paintMouth(brush: FaceBrush, expression: Expression): void {
  switch (expression) {
    case "CALM":
      paintLips(brush);
      break;
    case "STRAINED":
      return paintDentures(brush);
    case "HIT":
      return paintGasp(brush);
    case "TRIUMPHANT":
      return paintSmirk(brush);
    case "SULKING":
      return paintPursedLips(brush);
  }
  // Decades of cigarettes
  for (const x of [-0.18, -0.07, 0.05, 0.16]) {
    brush.stroke(
      [
        [x, 0.4],
        [x * 1.05, 0.47],
      ],
      0.026,
    );
    brush.stroke(
      [
        [x, 0.7],
        [x * 1.1, 0.78],
      ],
      0.026,
    );
  }
}

function paintLips(brush: FaceBrush): void {
  brush.fill(
    [
      [-0.25, 0.56],
      [-0.08, 0.5],
      [0, 0.53],
      [0.1, 0.49],
      [0.28, 0.53],
      [0.1, 0.63],
      [-0.1, 0.64],
    ],
    lipColor,
    0.035,
  );
  brush.stroke(
    [
      [-0.24, 0.565],
      [0, 0.575],
      [0.27, 0.54],
    ],
    0.035,
  );
}

function paintDentures(brush: FaceBrush): void {
  brush.fill(
    [
      [-0.3, 0.5],
      [-0.06, 0.44],
      [0.08, 0.44],
      [0.32, 0.47],
      [0.26, 0.68],
      [0, 0.73],
      [-0.26, 0.7],
    ],
    lipColor,
    0.035,
  );
  brush.fill(
    [
      [-0.24, 0.53],
      [0, 0.5],
      [0.26, 0.51],
      [0.22, 0.64],
      [0, 0.67],
      [-0.21, 0.65],
    ],
    palette.bone,
    0.03,
  );
  brush.fill(
    [
      [0.08, 0.5],
      [0.17, 0.5],
      [0.16, 0.58],
      [0.08, 0.58],
    ],
    goldTooth,
  );
  brush.stroke(
    [
      [-0.24, 0.59],
      [0, 0.59],
      [0.25, 0.57],
    ],
    0.03,
  );
  for (const x of [-0.15, -0.07, 0.01, 0.09, 0.17]) {
    brush.stroke(
      [
        [x, 0.5],
        [x, 0.67],
      ],
      0.022,
    );
  }
}

function paintGasp(brush: FaceBrush): void {
  brush.fill(
    [
      [-0.22, 0.48],
      [0.04, 0.42],
      [0.28, 0.46],
      [0.3, 0.68],
      [0.04, 0.8],
      [-0.24, 0.72],
    ],
    lipColor,
    0.035,
  );
  brush.fill(
    [
      [-0.16, 0.51],
      [0.04, 0.47],
      [0.22, 0.5],
      [0.23, 0.66],
      [0.03, 0.74],
      [-0.18, 0.68],
    ],
    throatColor,
  );
  // Her teeth come loose.
  brush.fill(
    [
      [-0.12, 0.56],
      [0.16, 0.49],
      [0.18, 0.57],
      [-0.1, 0.64],
    ],
    palette.bone,
    0.02,
  );
  brush.fill(
    [
      [0.06, 0.52],
      [0.13, 0.5],
      [0.14, 0.58],
      [0.08, 0.59],
    ],
    goldTooth,
  );
}

/** A smile, as far as she still knows how that works */
function paintSmirk(brush: FaceBrush): void {
  brush.fill(
    [
      [-0.26, 0.6],
      [-0.06, 0.56],
      [0.14, 0.52],
      [0.4, 0.4],
      [0.36, 0.55],
      [0.12, 0.68],
      [-0.12, 0.68],
    ],
    lipColor,
    0.035,
  );
  brush.fill(
    [
      [-0.06, 0.61],
      [0.14, 0.57],
      [0.34, 0.47],
      [0.3, 0.54],
      [0.12, 0.63],
    ],
    palette.bone,
    0.02,
  );
  brush.fill(
    [
      [0.1, 0.58],
      [0.19, 0.545],
      [0.18, 0.61],
      [0.12, 0.63],
    ],
    goldTooth,
  );
  brush.stroke(
    [
      [0.42, 0.32],
      [0.48, 0.42],
      [0.42, 0.54],
    ],
    0.045,
  );
}

function paintPursedLips(brush: FaceBrush): void {
  brush.fill(
    [
      [-0.13, 0.62],
      [-0.05, 0.54],
      [0.01, 0.57],
      [0.07, 0.53],
      [0.15, 0.6],
      [0.07, 0.67],
      [-0.05, 0.68],
    ],
    lipColor,
    0.035,
  );
  brush.strokeEvenly(
    [
      [-0.24, 0.68],
      [-0.12, 0.61],
      [0.02, 0.61],
      [0.14, 0.6],
      [0.26, 0.66],
    ],
    0.03,
  );
  // A mouth this tight has lines all around.
  for (const x of [-0.12, -0.04, 0.05, 0.13]) {
    brush.stroke(
      [
        [x * 1.5, 0.43],
        [x, 0.51],
      ],
      0.028,
    );
    brush.stroke(
      [
        [x, 0.71],
        [x * 1.5, 0.8],
      ],
      0.028,
    );
  }
}
