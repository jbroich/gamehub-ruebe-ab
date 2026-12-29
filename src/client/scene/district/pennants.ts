import type { Bone } from "three";
import { district as pads } from "../../../shared/map.ts";
import { cel } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addGroup, addPart } from "../ink/parts.ts";
import { hidePiece, Pieces } from "../minigame/pieces.ts";
import {
  createCylinder,
  createSlab,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { crampedSize, hidesAnother } from "./clear-pads.ts";
import { padHeight } from "./pads.ts";

/** At the edge of the pad, where the banner of an owner will stand later */
const place = { x: -0.62, z: -0.48 };

const cloth: FlatPoint[] = [
  [0, 0.32],
  [0, -0.32],
  [0.76, 0],
];

/** White flags on all turfs that nobody owns yet. */
export class Pennants {
  /** Belongs onto the stage. */
  readonly pieces = new Pieces();
  readonly #poles = new Map<number, Bone>();

  constructor() {
    for (const [number, { x, y, z, kind }] of pads.entries()) {
      if (kind !== "TURF") continue;
      const size = hidesAnother({ x, z }) ? crampedSize : 1;
      const pole = this.pieces.add((piece) => {
        const pennant = addGroup(piece);
        pennant.scale.setScalar(size);
        const wood = createCylinder(0.045, 0.055, 1.5, 8);
        addPart(pennant, wood, cel(palette.oldWood), [0, 0.75, 0]);
        const flag = createSlab(cloth, 0.03);
        addPart(pennant, flag, cel(palette.bone), [0.04, 1.17, -0.015]);
      });
      pole.position.set(x + place.x, y + padHeight, z + place.z);
      this.#poles.set(number, pole);
    }
  }

  /** From 0 for gone to 1, by the order of the pads, for the tests. */
  get sizes(): number[] {
    return [...this.#poles.values()].map(({ scale }) => scale.x);
  }

  /** The flag is gone as long as somebody owns the turf. */
  show(pad: number, isFree: boolean): void {
    const pole = this.#poles.get(pad);
    if (!pole) return;
    if (isFree) pole.scale.setScalar(1);
    else hidePiece(pole);
  }
}
