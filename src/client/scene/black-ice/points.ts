import type { Bone, Quaternion } from "three";
import { flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { createCone, createDisc, createPanel } from "../shapes/geometries.ts";

/** Bars and strokes, as on the display of a scale. */
const strokes = {
  top: [0, 1, true],
  middle: [0, 0, true],
  bottom: [0, -1, true],
  upperLeft: [-1, 0.5, false],
  upperRight: [1, 0.5, false],
  lowerLeft: [-1, -0.5, false],
  lowerRight: [1, -0.5, false],
  upperMiddle: [0, 0.5, false],
  lowerMiddle: [0, -0.5, false],
} as const;
type Stroke = keyof typeof strokes;

/** What a game can bring, and the double of it in the last one. */
const digits: Readonly<Record<number, readonly Stroke[]>> = {
  1: ["upperMiddle", "lowerMiddle"],
  2: ["top", "upperRight", "middle", "lowerLeft", "bottom"],
  3: ["top", "upperRight", "middle", "lowerRight", "bottom"],
  4: ["upperLeft", "upperRight", "middle", "lowerRight"],
  6: ["top", "upperLeft", "middle", "lowerLeft", "lowerRight", "bottom"],
};

const halfWidth = 0.075;
const halfHeight = 0.15;
const thickness = 0.055;
const radius = 0.27;

/** Above a block, what it is worth right now. */
export class PointSigns {
  readonly #signs = new Map<number, Bone>();

  constructor(pieces: Pieces) {
    for (const points of Object.keys(digits).map(Number)) {
      const sign = pieces.add((piece) => buildSign(piece, points));
      this.#signs.set(points, sign);
    }
  }

  hideAll(): void {
    for (const sign of this.#signs.values()) hidePiece(sign);
  }

  /** @param towardsCamera How the camera is turned, so that nobody reads askew. */
  show(
    points: number,
    { x, y, z }: { x: number; y: number; z: number },
    scale: number,
    towardsCamera: Quaternion,
  ): void {
    const sign = this.#signs.get(points);
    if (!sign) return;
    sign.position.set(x, y, z);
    sign.quaternion.copy(towardsCamera);
    sign.scale.setScalar(scale);
  }
}

function buildSign(sign: Thing, points: number): void {
  // Yellow for the best, so that the first look goes there.
  const isBest = points === 3 || points === 6;
  const color = flat(isBest ? palette.acid : palette.bone);
  addPart(sign, createDisc(radius, 22), color);
  const tip = addPart(sign, createCone(0.12, 0.16, 3), color);
  tip.position.set(0, -radius - 0.05, 0);
  tip.rotation.x = Math.PI;
  for (const name of digits[points] ?? []) {
    const [side, height, isLying] = strokes[name];
    const length = isLying ? 2 * halfWidth : halfHeight;
    const stroke = isLying
      ? createPanel(length + thickness, thickness)
      : createPanel(thickness, length + thickness);
    addDecal(sign, stroke, flat(palette.ink), [
      side * halfWidth,
      height * halfHeight,
      0.012,
    ]);
  }
}
