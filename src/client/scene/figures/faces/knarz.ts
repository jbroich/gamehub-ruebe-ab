import type { Drawing } from "../../ink/paint.ts";
import { palette } from "../../ink/palette.ts";
import { createRandom } from "../../shapes/random.ts";
import {
  bothSides,
  type Expression,
  type FaceBrush,
  paintFace,
  throatColor,
} from "../face-brush.ts";

export function paintKnarzFace(expression: Expression): Drawing {
  return paintFace(expression, (brush) => {
    paintEyes(brush, expression);
    for (const side of bothSides) {
      // Cheeks
      brush.stroke([
        [side * 0.56, 0.16],
        [side * 0.62, 0.36],
        [side * 0.5, 0.56],
      ]);
    }
    paintBrow(brush, expression);
    paintMouth(brush, expression);
    paintStubble(brush);
  });
}

function paintEyes(brush: FaceBrush, expression: Expression): void {
  for (const side of bothSides) {
    if (expression === "HIT" && side === -1) {
      // This one took the punch.
      brush.stroke(
        [
          [-0.44, -0.14],
          [-0.26, -0.02],
          [-0.1, 0.01],
        ],
        0.07,
      );
      brush.stroke(
        [
          [-0.42, 0.12],
          [-0.26, 0.04],
          [-0.1, 0.01],
        ],
        0.06,
      );
      continue;
    }
    const isWide = expression === "HIT";
    const isTired = expression === "SULKING";
    const isNarrow = expression === "STRAINED";
    brush.eye(
      [
        [side * 0.42, isWide ? -0.26 : isNarrow ? -0.12 : -0.2],
        [side * 0.1, isWide ? -0.12 : isTired ? -0.02 : -0.04],
        [side * 0.12, isWide ? 0.12 : 0.07],
        [side * 0.34, isWide ? 0.1 : isNarrow ? 0.02 : 0.04],
      ],
      0.03,
      [side * 0.21 + (isTired ? 0.06 : 0), isTired ? 0.05 : -0.01],
      isWide ? 0.035 : 0.05,
    );
    brush.stroke(
      [
        [side * 0.42, 0.08],
        [side * 0.28, 0.15],
        [side * 0.12, 0.12],
      ],
      0.04,
    );
    if (!isTired && !isNarrow) continue;
    brush.stroke(
      [
        [side * 0.4, 0.17],
        [side * 0.27, 0.23],
        [side * 0.14, 0.19],
      ],
      0.03,
    );
  }
}

/** One brow for both eyes, with wrinkles above. */
function paintBrow(brush: FaceBrush, expression: Expression): void {
  if (expression === "HIT") {
    // The blow tilts it.
    brush.fill([
      [-0.6, -0.2],
      [-0.5, -0.38],
      [-0.14, -0.2],
      [0.12, -0.36],
      [0.52, -0.64],
      [0.62, -0.46],
      [0.12, -0.17],
      [-0.1, 0],
    ]);
  } else {
    const inner = expression === "STRAINED" ? 0.03 : 0;
    const outer = expression === "SULKING" ? 0.12 : 0;
    brush.fill([
      [-0.6, -0.3 + outer],
      [-0.52, -0.5 + outer],
      [-0.14, -0.24 + inner],
      [0.14, -0.24 + inner],
      [0.52, -0.5 + outer],
      [0.6, -0.3 + outer],
      [0.08, -0.04 + inner],
      [-0.08, -0.04 + inner],
    ]);
  }
  for (const side of bothSides) {
    brush.stroke(
      [
        [side * 0.08, -0.34],
        [side * 0.03, -0.5],
      ],
      0.04,
    );
  }
}

function paintMouth(brush: FaceBrush, expression: Expression): void {
  switch (expression) {
    case "CALM":
      return paintGrimMouth(brush, 0);
    case "SULKING":
      return paintGrimMouth(brush, 0.12);
    case "STRAINED":
      brush.fill(
        [
          [-0.46, 0.34],
          [0, 0.3],
          [0.46, 0.34],
          [0.54, 0.52],
          [0.4, 0.66],
          [-0.4, 0.66],
          [-0.54, 0.52],
        ],
        palette.bone,
        0.055,
      );
      brush.stroke(
        [
          [-0.52, 0.5],
          [0, 0.47],
          [0.52, 0.5],
        ],
        0.045,
      );
      for (const x of [-0.36, -0.2, -0.04, 0.12, 0.28, 0.42]) {
        brush.stroke(
          [
            [x, 0.33],
            [x + 0.01, 0.65],
          ],
          0.028,
        );
      }
      break;
    case "HIT":
      brush.fill(
        [
          [-0.34, 0.4],
          [0, 0.28],
          [0.4, 0.34],
          [0.46, 0.56],
          [0.16, 0.76],
          [-0.24, 0.68],
        ],
        throatColor,
        0.05,
      );
      paintFangs(brush, 0.68, 0.44, 0.24);
      break;
    case "TRIUMPHANT":
      brush.fill(
        [
          [-0.54, 0.22],
          [-0.2, 0.32],
          [0.2, 0.32],
          [0.54, 0.22],
          [0.5, 0.54],
          [0.28, 0.76],
          [-0.28, 0.76],
          [-0.5, 0.54],
        ],
        throatColor,
        0.05,
      );
      brush.fill(
        [
          [-0.46, 0.27],
          [-0.2, 0.34],
          [0.2, 0.34],
          [0.46, 0.27],
          [0.4, 0.38],
          [-0.4, 0.38],
        ],
        palette.bone,
      );
      paintFangs(brush, 0.74, 0.42, 0.28);
      break;
  }
}

/** `drop` pulls the corners of the mouth down. */
function paintGrimMouth(brush: FaceBrush, drop: number): void {
  brush.strokeEvenly(
    [
      [-0.56, 0.5 + drop],
      [-0.3, 0.4],
      [0, 0.38],
      [0.3, 0.4],
      [0.56, 0.5 + drop],
    ],
    0.085,
  );
  // Tusks
  for (const side of bothSides) {
    brush.fill(
      [
        [side * 0.36, 0.43],
        [side * 0.17, 0.41],
        [side * 0.25, 0.2],
      ],
      palette.bone,
      0.028,
    );
  }
  brush.stroke(
    [
      [-0.2, 0.6 - drop * 0.4],
      [0, (drop ? 0.52 : 0.64) + drop * 0.2],
      [0.2, 0.6 - drop * 0.4],
    ],
    0.04 + drop * 0.25,
  );
}

/** The tusks of an open mouth. */
function paintFangs(
  brush: FaceBrush,
  bottom: number,
  top: number,
  distance: number,
): void {
  for (const side of bothSides) {
    brush.fill(
      [
        [side * (distance + 0.1), bottom - 0.02],
        [side * (distance - 0.1), bottom],
        [side * (distance - 0.02), top],
      ],
      palette.bone,
      0.025,
    );
  }
}

function paintStubble(brush: FaceBrush): void {
  const random = createRandom(12);
  for (let stubble = 0; stubble < 80; stubble++) {
    const [x, y] = [random.between(-0.62, 0.62), random.between(0.5, 0.92)];
    const isBelowMouth = y > 0.5 + Math.abs(x) * 0.1;
    const isOnChin = x ** 2 / 0.42 + (y - 0.4) ** 2 / 0.27 < 1;
    if (!isBelowMouth || !isOnChin) continue;
    brush.stroke(
      [
        [x, y],
        [x + 0.012, y + 0.035],
      ],
      0.018,
    );
  }
}
