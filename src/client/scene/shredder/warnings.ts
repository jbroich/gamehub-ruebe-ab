import type { Bone } from "three";
import type { Belt, BeltItem } from "../../../shared/minigames/shredder.ts";
import { shredder } from "../../../shared/minigames/shredder.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import { flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, layDown, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { createCutout, type FlatPoint } from "../shapes/geometries.ts";

/**
 * Crates come from behind the camera, so the picture cannot show them in time.
 * This much earlier than the rules put them on the belt, a sign in their lane
 * announces them.
 */
export const warningSteps = 0.5 * stepsPerSecond;
/** Between the figures and the lower edge of the picture. */
export const warningZ = 6.95;
/** From here on, everybody can see the thing itself. */
export const visibleZ = 7.9;
/** At most three lanes are blocked at once, and the next row may be close. */
const mostWarnings = 8;

/** Signs of light on the belt that say where something is about to come. */
export class Warnings {
  readonly #signs: Record<BeltItem["kind"], readonly Bone[]>;

  constructor(pieces: Pieces) {
    const createPool = (build: (piece: Thing) => void) =>
      Array.from({ length: mostWarnings }, () => pieces.add(build));
    this.#signs = {
      CRATE: createPool((sign) => buildSign(sign, crateSymbol)),
      BARREL: createPool((sign) => buildSign(sign, barrelSymbol)),
    };
  }

  /** @param isCalm Shows the signs without letting them blink. */
  show(belt: Belt, step: number, isCalm: boolean): void {
    const used = { CRATE: 0, BARREL: 0 };
    // The belt that is not there yet follows from the rules like everything.
    for (const item of belt.itemsAt(step + warningSteps)) {
      const urgency = urgencyOf(item, belt, step);
      const sign = this.#signs[item.kind][used[item.kind]];
      if (urgency === undefined || !sign) continue;
      used[item.kind]++;
      const pulse = isCalm ? 0 : Math.max(0, Math.sin(step * 0.75)) * 0.12;
      sign.position.set(item.x, 0.014, warningZ);
      sign.scale.set(
        0.8 + 0.2 * urgency + pulse,
        1,
        0.8 + 0.2 * urgency + pulse,
      );
    }
    for (const kind of ["CRATE", "BARREL"] as const) {
      this.#signs[kind].forEach((sign, index) => {
        if (index >= used[kind]) hidePiece(sign);
      });
    }
  }
}

/**
 * From 0, just announced, to 1, about to come into the picture. Undefined if
 * there is nothing to announce.
 */
function urgencyOf(
  item: BeltItem,
  belt: Belt,
  step: number,
): number | undefined {
  const pace = item.kind === "BARREL" ? shredder.barrelSpeed : 1;
  const ahead = belt.distanceAt(step + warningSteps) - belt.distanceAt(step);
  const z = item.z + ahead * pace;
  if (z - item.halfDepth < visibleZ) return undefined;
  const longest = shredder.entryZ + ahead * pace - visibleZ;
  return 1 - (z - item.halfDepth - visibleZ) / longest;
}

const signWidth = 1.2;
export const signDepth = 0.85;

/** Every sign is a plate of light with a symbol, so color is not all it has. */
function buildSign(sign: Thing, addSymbol: (sign: Thing) => void): void {
  addShape(sign, frameOf(0.09), palette.ink, 0);
  addShape(sign, frameOf(0), palette.acid, 0.004);
  addSymbol(sign);
}

/** An arrow as wide as the lane that points to where the thing will go. */
function frameOf(border: number): FlatPoint[] {
  const right = signWidth / 2 + border;
  const [bottom, top] = [-signDepth / 2 - border, signDepth / 2 + border * 1.4];
  return [
    [-right, bottom],
    [right, bottom],
    [right, top - 0.36],
    [0, top],
    [-right, top - 0.36],
  ];
}

function crateSymbol(sign: Thing): void {
  addShape(sign, boxOf(0.34, 0.27), palette.ink, 0.008);
  // Four triangles leave the shape of a crate nailed shut with a cross.
  const [far, near, gap] = [0.26, 0.2, 0.07];
  for (const side of [-1, 1]) {
    addShape(
      sign,
      [
        [side * far, symbolY - near + gap],
        [side * far, symbolY + near - gap],
        [side * gap, symbolY],
      ],
      palette.acid,
      0.012,
    );
    addShape(
      sign,
      [
        [-far + gap, symbolY + side * near],
        [far - gap, symbolY + side * near],
        [0, symbolY + side * gap],
      ],
      palette.acid,
      0.012,
    );
  }
}

function barrelSymbol(sign: Thing): void {
  addShape(sign, boxOf(0.42, 0.17), palette.ink, 0.008);
  for (const x of [-0.2, 0.06, 0.32]) {
    addShape(sign, boxOf(0.045, 0.17, x - 0.06), palette.acid, 0.012);
  }
}

const symbolY = -0.12;

function boxOf(halfWidth: number, halfHeight: number, x = 0): FlatPoint[] {
  return [
    [x - halfWidth, symbolY - halfHeight],
    [x + halfWidth, symbolY - halfHeight],
    [x + halfWidth, symbolY + halfHeight],
    [x - halfWidth, symbolY + halfHeight],
  ];
}

function addShape(
  sign: Thing,
  corners: readonly FlatPoint[],
  color: string,
  height: number,
): void {
  const paint = flat(color, { isPulledForward: true });
  layDown(addDecal(sign, createCutout(corners), paint, [0, height, 0]));
}
