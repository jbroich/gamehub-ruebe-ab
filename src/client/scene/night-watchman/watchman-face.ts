import type { Drawing } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import type { FlatPoint } from "../shapes/geometries.ts";
import {
  bothSides,
  FaceBrush,
  goldTooth,
  throatColor,
} from "../figures/face-brush.ts";

export const moods = ["ASLEEP", "DAZED", "ALERT", "FURIOUS"] as const;
export type Mood = (typeof moods)[number];

const lidColor = "#a5834f";
const bagColor = "#9a7690";
const size = 512;

/** He is the one thing everybody looks at, so his mood shows from far away. */
export function paintWatchmanFace(mood: Mood): Drawing {
  return {
    width: size,
    height: size,
    draw(context) {
      const brush = new FaceBrush(context, size);
      for (const side of bothSides) {
        paintBag(brush, side);
        // While dazed, only one of them opens.
        const isShut = mood === "ASLEEP" || (mood === "DAZED" && side === 1);
        if (isShut) paintShutEye(brush, side);
        else paintOpenEye(brush, mood, side);
        paintBrow(brush, mood, side);
      }
      paintWrinkles(brush);
      paintMouth(brush, mood);
    },
  };
}

function mirror(side: -1 | 1, points: readonly FlatPoint[]): FlatPoint[] {
  return points.map(([x, y]) => [x * side, y]);
}

/** Thirty years of night shifts. */
function paintBag(brush: FaceBrush, side: -1 | 1): void {
  brush.fill(
    mirror(side, [
      [0.2, -0.12],
      [0.7, -0.14],
      [0.66, 0.1],
      [0.45, 0.2],
      [0.24, 0.1],
    ]),
    bagColor,
  );
  for (const [y, thickness] of [
    [0.13, 0.045],
    [0.23, 0.035],
  ] as const) {
    brush.stroke(
      mirror(side, [
        [0.22, y - 0.08],
        [0.45, y + 0.04],
        [0.72, y - 0.12],
      ]),
      thickness,
    );
  }
}

function paintShutEye(brush: FaceBrush, side: -1 | 1): void {
  brush.fill(
    mirror(side, [
      [0.16, -0.2],
      [0.3, -0.36],
      [0.6, -0.38],
      [0.74, -0.2],
      [0.62, -0.06],
      [0.34, -0.04],
    ]),
    lidColor,
    0.04,
  );
  brush.strokeEvenly(
    mirror(side, [
      [0.16, -0.14],
      [0.44, -0.03],
      [0.75, -0.16],
    ]),
    0.07,
  );
}

function paintOpenEye(brush: FaceBrush, mood: Mood, side: -1 | 1): void {
  const isFurious = mood === "FURIOUS";
  const top = mood === "DAZED" ? -0.24 : -0.4;
  brush.eye(
    mirror(side, [
      [0.14, isFurious ? -0.14 : -0.2],
      [0.26, top + (isFurious ? 0.14 : 0)],
      [0.58, top - 0.04],
      [0.76, -0.22],
      [0.62, -0.02],
      [0.32, 0.02],
    ]),
    0.045,
    [side * 0.42, -0.18],
    mood === "DAZED" ? 0.1 : 0.065,
  );
}

function paintBrow(brush: FaceBrush, mood: Mood, side: -1 | 1): void {
  const heights: Record<Mood, FlatPoint> = {
    ASLEEP: [-0.5, -0.44],
    DAZED: side === -1 ? [-0.56, -0.62] : [-0.5, -0.42],
    ALERT: [-0.46, -0.66],
    FURIOUS: [-0.26, -0.66],
  };
  const [inside, outside] = heights[mood];
  // Bushy like everything that grows on him.
  brush.fill(
    mirror(side, [
      [0.08, inside + 0.04],
      [0.12, inside - 0.12],
      [0.3, (inside + outside) / 2 - 0.17],
      [0.52, outside - 0.14],
      [0.84, outside - 0.02],
      [0.7, outside + 0.02],
      [0.8, outside + 0.1],
      [0.56, outside + 0.05],
      [0.4, (inside + outside) / 2 + 0.07],
      [0.26, (inside + outside) / 2 + 0.02],
    ]),
    "#5d4a2c",
    0.03,
  );
}

function paintWrinkles(brush: FaceBrush): void {
  for (const [y, reach] of [
    [-0.78, 0.4],
    [-0.88, 0.26],
  ] as const) {
    brush.stroke(
      [
        [-reach, y + 0.03],
        [0.02, y],
        [reach, y + 0.04],
      ],
      0.035,
    );
  }
}

function paintMouth(brush: FaceBrush, mood: Mood): void {
  switch (mood) {
    case "ASLEEP": {
      // Hangs open, and something runs out of it.
      brush.dot([0.02, 0.5], 0.17, palette.ink, 0.14);
      brush.dot([0.02, 0.53], 0.12, throatColor, 0.08);
      brush.fill(
        [
          [-0.1, 0.38],
          [0, 0.38],
          [-0.01, 0.46],
          [-0.08, 0.46],
        ],
        palette.bone,
        0.02,
      );
      brush.fill(
        [
          [0.13, 0.56],
          [0.2, 0.57],
          [0.21, 0.78],
          [0.16, 0.84],
          [0.12, 0.76],
        ],
        "#9fd2df",
        0.025,
      );
      break;
    }
    case "DAZED":
      brush.strokeEvenly(
        [
          [-0.26, 0.5],
          [-0.08, 0.43],
          [0.08, 0.51],
          [0.28, 0.43],
        ],
        0.07,
      );
      break;
    case "ALERT":
      brush.strokeEvenly(
        [
          [-0.34, 0.54],
          [0, 0.42],
          [0.34, 0.54],
        ],
        0.08,
      );
      brush.fill(
        [
          [0.12, 0.44],
          [0.22, 0.47],
          [0.2, 0.58],
          [0.11, 0.55],
        ],
        goldTooth,
        0.025,
      );
      break;
    case "FURIOUS":
      brush.fill(
        [
          [-0.42, 0.42],
          [0, 0.32],
          [0.42, 0.42],
          [0.36, 0.72],
          [0, 0.82],
          [-0.36, 0.72],
        ],
        throatColor,
        0.05,
      );
      for (const [x, color] of [
        [-0.28, palette.bone],
        [-0.1, palette.bone],
        [0.16, goldTooth],
      ] as const) {
        brush.fill(
          [
            [x - 0.07, 0.37],
            [x + 0.08, 0.36],
            [x + 0.06, 0.52],
            [x - 0.05, 0.51],
          ],
          color,
          0.025,
        );
      }
  }
}
