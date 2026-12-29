import type { Object3D } from "three";
import type { Pad } from "../../../shared/map.ts";
import { cel, type Drawing, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, addThing, layDown } from "../ink/parts.ts";
import {
  createBall,
  createBox,
  createCutout,
  createCylinder,
  createPanel,
} from "../shapes/geometries.ts";
import { writeStencil } from "../shapes/stencil.ts";
import { rankAs } from "./emphasis.ts";
import { createHazardStripes, plankColorOf } from "./props.ts";

/**
 * How far the stage reaches from its middle. It hangs over the edge of the quay,
 * because the way needs the rest of the street.
 */
export const startReach = { x: 3.35, back: 1.2, front: 1.95 };
const deckHeight = 0.14;
const [left, right] = [-startReach.x, startReach.x];
const depth = startReach.back + startReach.front;
const middleZ = (startReach.front - startReach.back) / 2;

/** The letters lie in front of all feet, where only dice ever land. */
const lettering: Drawing = {
  width: 1024,
  height: 144,
  draw(context) {
    context.fillStyle = palette.acid;
    context.fillRect(0, 0, 1024, 144);
    context.strokeStyle = palette.ink;
    writeStencil(context, "START", { x: 512, y: 26, height: 92 });
  },
};

/** Where the gang has come ashore, with room for all of them. */
export function buildStartStage(district: Object3D, { x, y, z }: Pad): void {
  const stage = rankAs(addThing(district, [x, y, z]), "WAY");
  const plankCount = 14;
  const width = (right - left) / plankCount;
  for (let plank = 0; plank < plankCount; plank++) {
    const shape = createBox(width - 0.02, 0.12, depth, 0.015);
    addPart(stage, shape, cel(plankColorOf(plank)), [
      left + (plank + 0.5) * width,
      deckHeight - 0.06,
      middleZ,
    ]);
  }
  const front = createBox(right - left + 0.1, 0.34, 0.12, 0.02);
  addPart(stage, front, cel(palette.darkPlank), [
    0,
    deckHeight - 0.18,
    startReach.front + 0.05,
  ]);
  for (const post of [left + 0.3, 0, right - 0.3]) {
    const pile = createCylinder(0.15, 0.17, 1.5, 12);
    const place = [post, -0.62, startReach.front - 0.1] as const;
    addPart(stage, pile, cel(palette.oldWood), place);
    // Old tires, so that no barge ever scratches the wood
    const tire = createCylinder(0.24, 0.24, 0.14, 18);
    addPart(stage, tire, cel(palette.rubber), [
      post,
      -0.12,
      startReach.front + 0.18,
    ]).rotation.x = Math.PI / 2;
  }
  // Bollards on both sides, where nobody stands
  for (const side of [left + 0.22, right - 0.22]) {
    const iron = cel(palette.iron);
    const place = [side, deckHeight + 0.17, startReach.front - 0.3] as const;
    addPart(stage, createCylinder(0.1, 0.13, 0.34, 14), iron, place);
    const knob = createBall(0.15, 14, 10);
    const red = cel(palette.red);
    addPart(stage, knob, red, [side, deckHeight + 0.38, place[2]]);
  }
  const signs = rankAs(addThing(district, [x, y, z]), "PAD");
  const board = createPanel(4.6, 0.65);
  layDown(
    addDecal(signs, board, flat("#ffffff", { drawing: lettering }), [
      0,
      deckHeight + 0.006,
      startReach.front - 0.42,
    ]),
  );
  const edge = createPanel(right - left, 0.12);
  const stripes = flat("#ffffff", {
    drawing: createHazardStripes(right - left, 0.12, 40),
  });
  layDown(
    addDecal(signs, edge, stripes, [
      0,
      deckHeight + 0.005,
      startReach.front - 0.02,
    ]),
  );
  // This way to the first pad, which lies behind the right corner
  const arrow = createCutout([
    [0, 0.5],
    [-0.42, 0.02],
    [-0.17, 0.02],
    [-0.17, -0.4],
    [0.17, -0.4],
    [0.17, 0.02],
    [0.42, 0.02],
  ]);
  layDown(
    addDecal(signs, arrow, flat(palette.acid), [
      right - 0.45,
      deckHeight + 0.007,
      -startReach.back + 0.62,
    ]),
  );
}
