import { type Bone, type Object3D, Vector3 } from "three";
import { district as pads, type Pad } from "../../../shared/map.ts";
import { cel } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addGroup, addPart } from "../ink/parts.ts";
import { hidePiece, Pieces } from "../minigame/pieces.ts";
import {
  createCylinder,
  createSlab,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { crampedSize, hidesAnother, padHeight, polePlace } from "./pads.ts";

/** At the edge of the pad, where the banner of an owner will stand later */

const cloth: FlatPoint[] = [
  [0, 0.32],
  [0, -0.32],
  [0.76, 0],
];

export function buildPennant(parent: Object3D, pad: Pad): void {
  const pennant = addGroup(parent);
  if (hidesAnother(pad)) pennant.scale.setScalar(crampedSize);
  const wood = createCylinder(0.045, 0.055, 1.5, 8);
  addPart(pennant, wood, cel(palette.oldWood), [0, 0.75, 0]);
  const flag = createSlab(cloth, 0.03);
  addPart(pennant, flag, cel(palette.bone), [0.04, 1.17, -0.015]);
}

export function placeOfPennant({ x, y, z }: Pad): Vector3 {
  return new Vector3(x + polePlace.x, y + padHeight, z + polePlace.z);
}

/** White flags on all turfs that nobody owns yet. */
export class Pennants {
  /** Belongs onto the stage. */
  readonly pieces = new Pieces();
  readonly #poles = new Map<number, Bone>();

  constructor() {
    for (const [number, pad] of pads.entries()) {
      if (pad.kind !== "TURF") continue;
      const pole = this.pieces.add((piece) => buildPennant(piece, pad));
      pole.position.copy(placeOfPennant(pad));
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
