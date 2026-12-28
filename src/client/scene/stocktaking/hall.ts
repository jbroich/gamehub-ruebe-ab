import type { Bone, Object3D } from "three";
import {
  findBayCenter,
  shelfHalfWidth,
  stocktaking,
} from "../../../shared/minigames/stocktaking.ts";
import { addCrate, createHazardStripes } from "../district/props.ts";
import { cel, type Drawing, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addPart,
  addThing,
  layDown,
  type Position,
} from "../ink/parts.ts";
import { addHangingLamp, addStandingBarrel } from "../minigame/hall-props.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBox,
  createCylinder,
  createPanel,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { writeStencil } from "../shapes/stencil.ts";
import { wallZ } from "./measures.ts";

const { bayCount, bayWidth } = stocktaking;

/** The stolen part of the warehouse. Nothing in here moves. */
export function buildHall(hall: Object3D, halfDepth: number): void {
  const wall = createPanel(60, 20);
  addPart(hall, wall, cel("#7a4436"), [0, 8, wallZ - 0.4]);
  const random = createRandom(31);
  for (let brick = 0; brick < 90; brick++) {
    const row = Math.floor(random.between(0, 24));
    const shape = createPanel(random.between(0.34, 0.56), 0.18);
    const color = brick % 3 ? "#683729" : "#8c5140";
    addDecal(hall, shape, cel(color), [
      random.between(-14, 14),
      0.4 + row * 0.26,
      wallZ - 0.385,
    ]);
  }
  const floor = createPanel(60, 40);
  layDown(addPart(hall, floor, cel("#4a4355"), [0, 0, 8]));
  addFields(hall, halfDepth);
  for (const side of [-1, 1]) {
    addHangingLamp(hall, [side * 7.7, 5.7, -2.6], 0);
  }
  for (const [x, y, z, size, turn] of [
    [-7.2, 0, -3.1, 1.25, 0.15],
    [-7.1, 1.25, -3.2, 1, -0.2],
    [-8.5, 0, -2.6, 1.15, -0.25],
    [7.3, 0, -3.2, 1.3, -0.1],
    [8.7, 0, -2.9, 1.1, 0.3],
    [-7.9, 0, 2.7, 1.2, 0.35],
  ] as const) {
    addCrate(hall, [x, y, z], size, turn);
  }
  addStandingBarrel(hall, [7.1, 1.3, -3.2]);
  addStandingBarrel(hall, [7.4, 0, 1.6]);
  addStandingBarrel(hall, [8.3, 0, 1]);
  addTrolley(hall, [-7.4, 0, -0.4]);
}

/** Numbers as large as somebody, so that nobody can say they did not know. */
function createFieldNumber(text: string): Drawing {
  return {
    width: 256,
    height: 256,
    draw(context) {
      context.clearRect(0, 0, 256, 256);
      context.strokeStyle = "rgba(239, 228, 200, 0.92)";
      writeStencil(context, text, { x: 128, y: 38, height: 180, weight: 0.2 });
    },
  };
}

/** In front of every bay is the place for whoever thinks it is that one. */
function addFields(hall: Object3D, halfDepth: number): void {
  const depth = 2 * halfDepth;
  for (let bay = 0; bay < bayCount; bay++) {
    const x = findBayCenter(bay);
    const color = bay % 2 ? "#5d5570" : "#6a617e";
    const field = createPanel(bayWidth - 0.1, depth);
    layDown(addDecal(hall, field, cel(color), [x, 0.006, 0]));
    const number = createPanel(1.9, 1.9);
    const paint = cel("#ffffff", { drawing: createFieldNumber(`${bay + 1}`) });
    layDown(addDecal(hall, number, paint, [x, 0.012, 0.35]));
  }
  for (let line = 0; line <= bayCount; line++) {
    const x = -shelfHalfWidth + line * bayWidth;
    const stripe = createPanel(0.11, depth + 0.1);
    layDown(addDecal(hall, stripe, cel(palette.acid), [x, 0.016, 0]));
  }
  const stripes = createHazardStripes(2 * shelfHalfWidth + 0.2, 0.3, 34);
  const curb = createBox(2 * shelfHalfWidth + 0.2, 0.12, 0.3, 0.02);
  addPart(hall, curb, cel(palette.ink), [0, 0.02, halfDepth + 0.18]);
  const top = createPanel(2 * shelfHalfWidth + 0.2, 0.28);
  layDown(
    addDecal(hall, top, cel("#ffffff", { drawing: stripes }), [
      0,
      0.084,
      halfDepth + 0.18,
    ]),
  );
}

/** For everything that is heavier than a clean conscience. */
function addTrolley(hall: Object3D, position: Position): void {
  const trolley = addThing(hall, position, 0.5);
  const steel = cel(palette.red);
  addPart(trolley, createBox(0.9, 0.08, 0.6, 0.02), steel, [0, 0.14, 0.2]);
  for (const side of [-1, 1]) {
    const pole = createCylinder(0.04, 0.04, 1.7, 10);
    addPart(trolley, pole, steel, [side * 0.34, 0.95, -0.12]);
    const wheel = createCylinder(0.17, 0.17, 0.1, 18);
    addPart(trolley, wheel, cel(palette.rubber), [
      side * 0.45,
      0.17,
      -0.18,
    ]).rotation.z = Math.PI / 2;
  }
  for (const y of [0.6, 1.1, 1.72]) {
    const rung = createCylinder(0.03, 0.03, 0.72, 8);
    addPart(trolley, rung, steel, [0, y, -0.12]).rotation.z = Math.PI / 2;
  }
  addPart(
    trolley,
    createBox(0.7, 0.5, 0.5, 0.03),
    cel(palette.palePlank),
    [0, 0.44, 0.2],
  );
  addPart(
    trolley,
    createBox(0.55, 0.4, 0.45, 0.03),
    cel(palette.plank),
    [0.04, 0.9, 0.18],
  );
}

/** Lights up the field of the bay it was. */
export class AnswerFields {
  readonly #lights: readonly Bone[];

  constructor(pieces: Pieces, halfDepth: number) {
    this.#lights = Array.from({ length: bayCount }, (_, bay) => {
      const light = pieces.add((piece) => {
        const border = 0.16;
        const [width, depth] = [bayWidth - 0.14, 2 * halfDepth - 0.06];
        const paint = flat(palette.acid, { isPulledForward: true });
        for (const side of [-1, 1]) {
          const long = createPanel(width, border);
          layDown(addDecal(piece, long, paint, [0, 0, (side * depth) / 2]));
          const short = createPanel(border, depth);
          layDown(addDecal(piece, short, paint, [(side * width) / 2, 0, 0]));
        }
        const glow = flat("#fff3a0", { isPulledForward: true });
        for (let ray = 0; ray < 5; ray++) {
          const shape = createPanel(0.12, depth - 0.7);
          const x = (ray - 2) * (width / 6.2);
          const part = layDown(addDecal(piece, shape, glow, [x, -0.002, 0]));
          part.rotation.z = 0.35;
        }
      });
      light.position.set(findBayCenter(bay), 0.03, 0);
      return light;
    });
  }

  show(bay: number | undefined): void {
    this.#lights.forEach((light, index) => {
      if (index === bay) light.scale.setScalar(1);
      else hidePiece(light);
    });
  }
}
