import type { Drawing } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import type { FlatPoint } from "../shapes/geometries.ts";
import {
  bothSides,
  FaceBrush,
  goldTooth,
  throatColor,
} from "../figures/face-brush.ts";

/** What her face can tell. The first two take turns while she talks. */
export const hostFaces = [
  "SHOUTING",
  "MUTTERING",
  "LAUGHING",
  "BORED",
  "SHOCKED",
] as const;
export type HostFace = (typeof hostFaces)[number];

/** The width of her face compared to its height. She is a tray, after all. */
export const faceStretch = 1.36;
const pixelHeight = 640;
const pixelWidth = Math.round(pixelHeight * faceStretch);

const shadowColor = "#3f8fa0";
const lipColor = "#c23a2a";

/** From -1.36 to 1.36 across, and from -1 to 1 from top to bottom. */
export function paintHostFace(face: HostFace): Drawing {
  return {
    width: pixelWidth,
    height: pixelHeight,
    draw(context) {
      context.translate((pixelWidth - pixelHeight) / 2, 0);
      const brush = new FaceBrush(context, pixelHeight);
      for (const side of bothSides) paintEye(brush, side, looks[face]);
      paintNose(brush);
      paintMouth(brush, face);
      paintMarks(brush);
    },
  };
}

interface Look {
  /** Upper lid outside and inside, and the lower one. */
  readonly lid: readonly [outside: number, inside: number, lower: number];
  readonly pupil: FlatPoint;
  readonly pupilRadius: number;
  /** How much higher the brows are than usual, for the left and the right. */
  readonly brow: readonly [left: number, right: number];
}

const looks: Record<HostFace, Look> = {
  SHOUTING: {
    lid: [-0.43, -0.29, -0.13],
    pupil: [0.02, -0.25],
    pupilRadius: 0.07,
    brow: [-0.02, 0.15],
  },
  MUTTERING: {
    lid: [-0.39, -0.27, -0.14],
    pupil: [0.02, -0.24],
    pupilRadius: 0.07,
    brow: [-0.04, 0.1],
  },
  LAUGHING: {
    lid: [-0.33, -0.31, -0.2],
    pupil: [0, -0.26],
    pupilRadius: 0.07,
    brow: [0.1, 0.12],
  },
  BORED: {
    lid: [-0.27, -0.27, -0.12],
    pupil: [0.13, -0.24],
    pupilRadius: 0.08,
    brow: [-0.02, 0.02],
  },
  SHOCKED: {
    lid: [-0.56, -0.5, -0.08],
    pupil: [0, -0.3],
    pupilRadius: 0.045,
    brow: [0.2, 0.24],
  },
};

/** Too much paint on the lids, and brows she draws on herself. */
function paintEye(brush: FaceBrush, side: -1 | 1, look: Look): void {
  const { lid, pupil, pupilRadius, brow } = look;
  const [outside, inside, lower] = lid;
  const lift = brow[side === -1 ? 0 : 1];
  brush.fill(
    [
      [side * 0.93, outside + 0.05],
      [side * 0.86, outside - 0.13],
      [side * 0.5, outside - 0.2],
      [side * 0.24, inside - 0.1],
      [side * 0.2, inside + 0.02],
    ],
    shadowColor,
    0.03,
  );
  brush.eye(
    [
      [side * 0.86, outside + 0.03],
      [side * 0.55, (outside + inside) / 2 - 0.05],
      [side * 0.23, inside],
      [side * 0.25, lower],
      [side * 0.55, lower + 0.05],
      [side * 0.8, lower],
    ],
    0.035,
    [side * 0.5 + pupil[0], pupil[1]],
    pupilRadius,
  );
  // The upper lid is as heavy as the evening is long.
  brush.strokeEvenly(
    [
      [side * 0.96, outside - 0.03],
      [side * 0.56, (outside + inside) / 2 - 0.06],
      [side * 0.2, inside],
    ],
    0.075,
  );
  // One smeared lash on each side
  brush.stroke(
    [
      [side * 0.9, outside],
      [side * 1.03, outside - 0.05],
    ],
    0.05,
  );
  brush.strokeEvenly(
    [
      [side * 1.04, -0.62 - lift],
      [side * 0.76, -0.74 - lift * 1.2],
      [side * 0.13, -0.44 - lift * 0.35],
    ],
    0.135,
  );
  brush.stroke(
    [
      [side * 0.74, lower + 0.13],
      [side * 0.52, lower + 0.18],
      [side * 0.3, lower + 0.12],
    ],
    0.045,
  );
}

function paintNose(brush: FaceBrush): void {
  brush.stroke(
    [
      [-0.03, -0.16],
      [-0.12, 0.07],
      [0.08, 0.08],
    ],
    0.06,
  );
}

function paintMouth(brush: FaceBrush, face: HostFace): void {
  switch (face) {
    case "SHOUTING":
      paintBigMouth(brush, [
        [-0.62, 0.3],
        [-0.2, 0.2],
        [0.3, 0.2],
        [0.76, 0.14],
        [0.7, 0.55],
        [0.34, 0.84],
        [-0.16, 0.86],
        [-0.52, 0.62],
      ]);
      paintTeeth(brush, [
        [-0.5, 0.31],
        [-0.24, 0.27],
        [0.02, 0.265],
        [0.28, 0.265],
        [0.56, 0.23],
      ]);
      return;
    case "MUTTERING":
      return paintMutter(brush);
    case "LAUGHING":
      paintBigMouth(brush, [
        [-0.86, 0.12],
        [-0.4, 0.24],
        [0.4, 0.24],
        [0.9, 0.06],
        [0.74, 0.58],
        [0.32, 0.88],
        [-0.3, 0.88],
        [-0.7, 0.6],
      ]);
      paintTeeth(brush, [
        [-0.66, 0.24],
        [-0.36, 0.3],
        [-0.04, 0.305],
        [0.3, 0.305],
        [0.66, 0.2],
      ]);
      return;
    case "BORED":
      return paintPout(brush);
    case "SHOCKED":
      paintBigMouth(brush, [
        [-0.2, 0.24],
        [0.16, 0.22],
        [0.36, 0.44],
        [0.3, 0.8],
        [0.02, 0.9],
        [-0.26, 0.78],
        [-0.34, 0.46],
      ]);
      paintTeeth(brush, [
        [-0.16, 0.31],
        [-0.01, 0.29],
        [0.16, 0.3],
      ]);
  }
}

function paintBigMouth(brush: FaceBrush, corners: readonly FlatPoint[]): void {
  brush.fill(corners, lipColor, 0.05);
  const [x, y] = middleOf(corners);
  const inside = corners.map(([cornerX, cornerY]): FlatPoint => [
    x + (cornerX - x) * 0.86,
    y + (cornerY - y) * 0.8,
  ]);
  brush.fill(inside, throatColor, 0.03);
  // A tongue that has seen a lot of work
  brush.fill(
    [
      [x - 0.22, y + 0.2],
      [x, y + 0.09],
      [x + 0.24, y + 0.18],
      [x + 0.16, y + 0.25],
      [x - 0.14, y + 0.26],
    ],
    "#8f2430",
  );
}

function middleOf(corners: readonly FlatPoint[]): FlatPoint {
  const middle = (axis: 0 | 1) => {
    const values = corners.map((corner) => corner[axis]);
    return (Math.min(...values) + Math.max(...values)) / 2;
  };
  return [middle(0), middle(1)];
}

/** Hang down from a line. The second one is gold, and one is missing. */
function paintTeeth(brush: FaceBrush, line: readonly FlatPoint[]): void {
  for (let tooth = 0; tooth < line.length - 1; tooth++) {
    const [left, right] = [line[tooth], line[tooth + 1]];
    if (!left || !right || (line.length > 3 && tooth === 2)) continue;
    const length = tooth % 2 ? 0.17 : 0.13;
    brush.fill(
      [
        [left[0] + 0.02, left[1]],
        [right[0] - 0.02, right[1]],
        [right[0] - 0.05, right[1] + length],
        [left[0] + 0.04, left[1] + length * 0.9],
      ],
      tooth === 1 ? goldTooth : palette.bone,
      0.025,
    );
  }
}

/** Only one corner of the mouth is open, the other one is resting. */
function paintMutter(brush: FaceBrush): void {
  brush.fill(
    [
      [-0.6, 0.42],
      [-0.1, 0.36],
      [0.34, 0.3],
      [0.74, 0.2],
      [0.66, 0.44],
      [0.3, 0.58],
      [-0.14, 0.56],
    ],
    lipColor,
    0.045,
  );
  brush.fill(
    [
      [-0.36, 0.44],
      [0.3, 0.38],
      [0.64, 0.28],
      [0.56, 0.4],
      [0.24, 0.49],
    ],
    throatColor,
  );
  paintTeeth(brush, [
    [-0.02, 0.4],
    [0.2, 0.38],
    [0.4, 0.34],
  ]);
}

function paintPout(brush: FaceBrush): void {
  brush.fill(
    [
      [-0.44, 0.56],
      [-0.12, 0.43],
      [0.04, 0.47],
      [0.2, 0.42],
      [0.5, 0.6],
      [0.18, 0.68],
      [-0.14, 0.68],
    ],
    lipColor,
    0.045,
  );
  brush.strokeEvenly(
    [
      [-0.52, 0.66],
      [-0.2, 0.55],
      [0.2, 0.545],
      [0.6, 0.7],
    ],
    0.05,
  );
}

function paintMarks(brush: FaceBrush): void {
  // A crack that somebody has stitched up
  brush.stroke(
    [
      [-1.12, -0.98],
      [-1.02, -0.7],
      [-1.1, -0.45],
      [-0.98, -0.2],
    ],
    0.045,
  );
  for (const y of [-0.8, -0.56, -0.34]) {
    brush.strokeEvenly(
      [
        [-1.16, y - 0.03],
        [-1.06, y],
        [-0.96, y + 0.05],
      ],
      0.035,
    );
  }
  // Dirt from the last delivery
  for (const [x, y, size] of [
    [0.98, 0.74, 0.05],
    [1.08, 0.84, 0.03],
    [0.9, 0.88, 0.026],
    [-0.98, 0.82, 0.04],
    [-0.86, 0.9, 0.024],
  ] as const) {
    brush.dot([x, y], size, "#6f5a3c");
  }
  brush.dot([-0.72, 0.18], 0.045);
  // Lines of somebody who has been shouting for thirty years
  brush.stroke(
    [
      [-0.93, 0.08],
      [-1.02, 0.36],
      [-0.9, 0.62],
    ],
    0.055,
  );
  brush.stroke(
    [
      [0.98, 0.04],
      [1.07, 0.32],
      [0.96, 0.58],
    ],
    0.055,
  );
}
