import type { Bone, Object3D } from "three";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, addThing } from "../ink/parts.ts";
import type { Pieces } from "../minigame/pieces.ts";
import {
  createBlock,
  createCutout,
  createCylinder,
  createDisc,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { wallZ } from "./measures.ts";

const radius = 0.95;
const place = { x: 0, y: 4.15, z: wallZ + 0.55 } as const;
/** The hand starts here and ends straight up, where the red part is. */
const wholeTurn = 1.5 * Math.PI;

/** Everybody down there only has eyes for this one. */
export class WallClock {
  readonly #hand: Bone;

  constructor(hall: Object3D, pieces: Pieces) {
    const clock = addThing(hall, [place.x, place.y, place.z]);
    const rim = createCylinder(radius, radius, 0.2, 36);
    addPart(clock, rim, cel(palette.iron)).rotation.x = Math.PI / 2;
    const face = createDisc(radius - 0.12, 36);
    addPart(clock, face, flat(palette.bone), [0, 0, 0.11]).castShadow = false;
    // The last sixth before the shift ends.
    addDecal(
      clock,
      createWedge(wholeTurn / 6),
      flat(palette.red),
      [0, 0, 0.12],
    );
    for (let mark = 0; mark < 12; mark++) {
      const angle = (mark / 12) * 2 * Math.PI;
      const reach = radius - 0.24;
      const tick = createBlock(0.05, mark % 3 ? 0.1 : 0.2, 0.01);
      const part = addDecal(clock, tick, flat(palette.ink), [
        Math.sin(angle) * reach,
        Math.cos(angle) * reach,
        0.13,
      ]);
      part.rotation.z = -angle;
    }
    this.#hand = pieces.add((piece) => {
      const ink = flat(palette.ink);
      addPart(piece, createBlock(0.09, 0.74, 0.04), ink, [0, 0.28, 0]);
      const hub = createCylinder(0.1, 0.1, 0.06, 14);
      addPart(piece, hub, cel(palette.red)).rotation.x = Math.PI / 2;
    });
    this.#hand.position.set(place.x, place.y, place.z + 0.18);
  }

  /** @param share How much of the shift is over, from 0 to 1. */
  show(share: number): void {
    this.#hand.rotation.z = wholeTurn * (1 - Math.min(1, share));
  }
}

/** From straight up to the left by so many radians. */
function createWedge(angle: number) {
  const reach = radius - 0.12;
  const corners: FlatPoint[] = [[0, 0]];
  for (let step = 0; step <= 8; step++) {
    const at = (step / 8) * angle;
    corners.push([-Math.sin(at) * reach, Math.cos(at) * reach]);
  }
  return createCutout(corners);
}
