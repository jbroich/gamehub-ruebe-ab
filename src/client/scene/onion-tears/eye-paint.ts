import type { Look } from "../../minigames/onion-tears/onion-watch.ts";
import type { FaceBrush } from "../figures/face-brush.ts";
import { palette } from "../ink/palette.ts";
import type { FlatPoint } from "../shapes/geometries.ts";

/** An eye on a face, whose middle is at 0 and whose edges are at -1 and 1. */
export interface EyeSpot {
  readonly x: number;
  readonly y: number;
  readonly halfWidth: number;
  readonly halfHeight: number;
}

export interface EyePlan {
  readonly left: EyeSpot;
  readonly right: EyeSpot;
  readonly lidColor: string;
}

const water = "#8fe3ff";
/** The more it burns, the less white is left in the eyes. */
const redness = { 1: "#ff4a3038", 2: "#ff362470", 3: "#ff2a1aa8" } as const;

/** Paints what the onion does to both eyes, on top of the usual face. */
export function paintLook(
  brush: FaceBrush,
  { left, right, lidColor }: EyePlan,
  look: Look,
): void {
  for (const eye of [left, right]) {
    switch (look) {
      case 0:
        break;
      case 1:
      case 2:
      case 3:
        paintBurningEye(brush, eye, look);
        break;
      case "SHUT":
        paintShutEye(brush, eye, lidColor);
        paintStream(brush, eye, 0.3, 0.3, 0.05);
        break;
      case "WEEPING":
        for (const place of [-0.55, 0.1, 0.65]) {
          paintStream(brush, eye, place, 0.95 - 0.1 * Math.abs(place), 0.1);
        }
        paintShutEye(brush, eye, lidColor);
        break;
    }
  }
}

function paintBurningEye(brush: FaceBrush, eye: EyeSpot, stage: 1 | 2 | 3) {
  const { x, y, halfWidth, halfHeight } = eye;
  const side = Math.sign(x);
  brush.dot([x, y], halfWidth * 0.94, redness[stage], halfHeight);
  const veinCount = [0, 3, 5][stage - 1] ?? 0;
  for (let vein = 0; vein < veinCount; vein++) {
    const from = y + halfHeight * (0.7 - (1.4 * vein) / (veinCount - 1));
    const start = x + side * halfWidth * 0.95;
    brush.stroke(
      [
        [start, from],
        [x + side * halfWidth * 0.6, from * 0.6 + y * 0.4 + 0.012],
        [x + side * halfWidth * 0.28, y + (from - y) * 0.35],
      ],
      0.022,
      palette.red,
    );
  }
  if (stage === 1) return paintWaterline(brush, eye, 0.55);
  // Rims like after three nights without sleep
  for (const direction of [-1, 1]) {
    brush.stroke(
      [
        [x - halfWidth * 1.05, y],
        [x, y + direction * halfHeight * 1.25],
        [x + halfWidth * 1.05, y],
      ],
      stage === 3 ? 0.07 : 0.045,
      "#c92a18",
    );
  }
  paintStream(brush, eye, side * 0.4, stage === 3 ? 0.85 : 0.42, 0.065);
  if (stage === 3) paintStream(brush, eye, side * -0.35, 0.5, 0.055);
  paintWaterline(brush, eye, stage === 3 ? 1.1 : 0.8);
}

/** The lower lid is a lake, and it is about to flood. */
function paintWaterline(
  brush: FaceBrush,
  { x, y, halfWidth, halfHeight }: EyeSpot,
  depth: number,
): void {
  const top = y + halfHeight * (1 - 0.7 * depth);
  const lake: FlatPoint[] = [
    [x - halfWidth * 0.86, top],
    [x - halfWidth * 0.3, top + 0.02],
    [x + halfWidth * 0.3, top - 0.01],
    [x + halfWidth * 0.86, top],
    [x + halfWidth * 0.55, y + halfHeight * (1 + 0.3 * depth)],
    [x, y + halfHeight * (1.1 + 0.4 * depth)],
    [x - halfWidth * 0.55, y + halfHeight * (1 + 0.3 * depth)],
  ];
  brush.fill(lake, water, 0.022);
  brush.dot([x - halfWidth * 0.35, top + 0.045], 0.028, "#ffffff");
}

/** @param place From -1 to 1 along the eye, where it runs over. */
function paintStream(
  brush: FaceBrush,
  { x, y, halfWidth, halfHeight }: EyeSpot,
  place: number,
  length: number,
  width: number,
): void {
  const from = [x + halfWidth * place, y + halfHeight * 0.9] as const;
  const bottom = from[1] + length;
  const half = width / 2;
  brush.fill(
    [
      [from[0] - half * 0.7, from[1]],
      [from[0] + half * 0.7, from[1]],
      [from[0] + half * 1.1, bottom - half * 2.4],
      [from[0] + half * 1.25, bottom - half],
      [from[0], bottom],
      [from[0] - half * 1.25, bottom - half],
      [from[0] - half * 1.1, bottom - half * 2.4],
    ],
    water,
    0.024,
  );
}

/** Pressed together as if that helped. */
function paintShutEye(
  brush: FaceBrush,
  { x, y, halfWidth, halfHeight }: EyeSpot,
  lidColor: string,
): void {
  const side = Math.sign(x);
  const height = Math.max(0.13, halfHeight * 1.12);
  const lid = Array.from({ length: 20 }, (_, corner): FlatPoint => {
    const angle = (corner / 20) * 2 * Math.PI;
    return [
      x + Math.cos(angle) * halfWidth * 1.12,
      y + Math.sin(angle) * height,
    ];
  });
  brush.fill(lid, lidColor, 0.03);
  brush.stroke(
    [
      [x - halfWidth * 1.1, y - 0.03],
      [x, y + height * 0.42],
      [x + halfWidth * 1.1, y - 0.03],
    ],
    0.09,
  );
  for (const [rise, length] of [
    [-0.1, 0.13],
    [0, 0.16],
    [0.1, 0.12],
  ] as const) {
    brush.stroke(
      [
        [x + side * halfWidth * 1.12, y + rise * 0.5],
        [x + side * (halfWidth * 1.12 + length), y + rise],
      ],
      0.035,
    );
  }
}
