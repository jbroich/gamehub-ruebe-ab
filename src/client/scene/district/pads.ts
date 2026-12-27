import type { Object3D } from "three";
import { district as pads, type Pad } from "../../../shared/map.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, addThing, layDown } from "../ink/parts.ts";
import {
  createBall,
  createCylinder,
  createDisc,
} from "../shapes/geometries.ts";
import { padSymbols } from "./pad-symbols.ts";

/** How far a figure stands above the ground of its pad. */
export const padHeight = 0.14;
const cornerCount = 8;

/** The pads of the board, with a dotted line wherever a way leads. */
export function buildPads(district: Object3D): void {
  for (const pad of pads) addPad(district, pad);
  for (const pad of pads) {
    for (const { to } of pad.next) {
      const next = pads[to];
      if (next) addDots(district, pad, next);
    }
  }
}

/** A steel plate, held by a rivet at every corner. */
function addPad(district: Object3D, { x, y, z, kind }: Pad): void {
  const pad = addThing(district, [x, y, z]);
  const plate = createCylinder(0.66, 0.7, padHeight, cornerCount);
  const steel = addPart(pad, plate, cel("#cfd2c4"), [0, padHeight / 2, 0]);
  steel.rotation.y = Math.PI / cornerCount;
  const symbol = createDisc(0.57, cornerCount, Math.PI / cornerCount);
  const paint = cel("#ffffff", { drawing: padSymbols[kind] });
  layDown(addDecal(pad, symbol, paint, [0, 0.146, 0]));
  for (let rivet = 0; rivet < cornerCount; rivet++) {
    const angle = rivet * 0.785;
    addDecal(pad, createBall(0.028, 6, 5), flat(palette.ink), [
      Math.cos(angle) * 0.615,
      0.15,
      Math.sin(angle) * 0.615,
    ]);
  }
}

function addDots(district: Object3D, from: Pad, to: Pad): void {
  // Ramps and bridges show the way themselves.
  if (from.y > 0.05 || to.y > 0.05) return;
  const distance = Math.hypot(to.x - from.x, to.z - from.z);
  for (let way = 0.84; way < distance - 0.76; way += 0.2) {
    const progress = way / distance;
    const dot = addDecal(district, createDisc(0.05, 10), flat(palette.bone), [
      from.x + (to.x - from.x) * progress,
      0.012,
      from.z + (to.z - from.z) * progress,
    ]);
    layDown(dot);
  }
}
