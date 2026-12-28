import { type Object3D, Vector3 } from "three";
import { riggedScales } from "../../../shared/minigames/rigged-scales.ts";
import { cel, type Drawing, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, addThing, layDown } from "../ink/parts.ts";
import { addHangingLamp } from "../minigame/hall-props.ts";
import {
  createBox,
  createCone,
  createCylinder,
  createDisc,
  createPanel,
  createTube,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import {
  beamY,
  dialRadius,
  dialY,
  scaleX,
  scaleZ,
  spoutY,
  spoutZ,
  wallZ,
} from "./measures.ts";

const pipeColor = "#5f7f86";
const housing = "#c9402a";

/** The weighing hall, where nobody has ever been told the truth. */
export function buildShop(shop: Object3D, places: readonly number[]): void {
  const reach = Math.max(...places) + 4.5;
  buildRoom(shop, reach);
  const beam = createBox(2 * reach + 3, 0.26, 0.3, 0.03);
  const wood = cel(palette.darkPlank);
  // Nothing up there may put anybody below it into the dark.
  addPart(shop, beam, wood, [0, beamY + 0.2, scaleZ]).castShadow = false;
  for (const x of places) {
    addChute(shop, x + scaleX);
    addDial(shop, x + scaleX);
  }
}

function buildRoom(shop: Object3D, reach: number): void {
  const wall = createPanel(44, 12);
  addPart(shop, wall, cel("#2b5f6c"), [0, 5, wallZ]);
  // Tiles up to the height of a head, washed down every night.
  const drawing = createTiles();
  const tiles = createPanel(44, 2.1);
  const paint = cel("#ffffff", { drawing });
  addDecal(shop, tiles, paint, [0, 1.05, wallZ + 0.012]);
  const ledge = createBox(44, 0.14, 0.16, 0.02);
  addPart(shop, ledge, cel("#1c4350"), [0, 2.15, wallZ + 0.08]);
  const floor = createPanel(44, 26);
  layDown(addPart(shop, floor, cel("#3b6470"), [0, 0, 8]));
  const joint = flat("#2c4f5b");
  for (let line = -8; line <= 8; line++) {
    const across = createPanel(0.035, 14);
    layDown(addDecal(shop, across, joint, [line * 1.3 + 0.4, 0.004, 4]));
  }
  for (let line = 0; line < 6; line++) {
    const along = createPanel(30, 0.035);
    layDown(addDecal(shop, along, joint, [0, 0.004, line * 1.3 - 1.2]));
  }
  const gutter = createPanel(40, 0.34);
  layDown(addDecal(shop, gutter, flat("#20404b"), [0, 0.006, 1.85]));
  for (const side of [-1, 1]) {
    addHangingLamp(shop, [side * (reach - 1.6), 3.7, -1.1], 0);
    addSacks(shop, side * (reach - 1.5), side);
  }
}

function createTiles(): Drawing {
  return {
    width: 2048,
    height: 128,
    draw(context) {
      const random = createRandom(9);
      const size = 128 / 6;
      for (let column = 0; column < 2048 / size; column++) {
        for (let row = 0; row < 6; row++) {
          const isDirty = random.between(0, 1) < 0.1;
          context.fillStyle = isDirty ? "#8fb0ab" : "#b8cfc6";
          if (row === 1) context.fillStyle = "#2f7f92";
          context.fillRect(column * size, row * size, size, size);
        }
      }
      context.strokeStyle = "#5f8783";
      context.lineWidth = 2;
      context.beginPath();
      for (let column = 0; column < 2048 / size; column++) {
        context.moveTo(column * size, 0);
        context.lineTo(column * size, 128);
      }
      for (let row = 0; row < 6; row++) {
        context.moveTo(0, row * size);
        context.lineTo(2048, row * size);
      }
      context.stroke();
    },
  };
}

function addSacks(shop: Object3D, x: number, side: number): void {
  for (const [aside, height, z, turn] of [
    [0, 0, -1.5, 0.2],
    [0.75, 0, -1.35, -0.3],
    [0.35, 0.5, -1.5, 0.6],
  ] as const) {
    const sack = addThing(shop, [x + side * aside, height, z], turn);
    const cloth = cel(height > 0 ? "#c8b07a" : "#b39a66");
    const body = createBox(0.78, 0.5, 0.52, 0.16);
    addPart(sack, body, cloth, [0, 0.25, 0]);
    const seam = createBox(0.1, 0.36, 0.54, 0.02);
    addPart(sack, seam, cel(palette.rust), [side * 0.3, 0.25, 0]);
  }
}

/** Out of the wall and down to the plate. Whatever is sold comes this way. */
function addChute(shop: Object3D, x: number): void {
  const chute = addThing(shop);
  const steel = cel(pipeColor);
  const pipe = createTube(
    [
      new Vector3(x, 2.75, wallZ),
      new Vector3(x, 2.72, wallZ + 0.9),
      new Vector3(x, 2.45, -0.35),
      new Vector3(x, 1.98, spoutZ - 0.12),
    ],
    { radius: 0.19, segments: 22, sides: 14 },
  );
  addPart(chute, pipe, steel);
  const flange = createCylinder(0.3, 0.3, 0.12, 18);
  const ring = addPart(chute, flange, cel(palette.iron), [
    x,
    2.75,
    wallZ + 0.1,
  ]);
  ring.rotation.x = Math.PI / 2;
  const spout = createCylinder(0.21, 0.16, 0.3, 18);
  addPart(chute, spout, cel(palette.acid), [x, spoutY + 0.13, spoutZ]);
}

function addDial(shop: Object3D, x: number): void {
  const dial = addThing(shop, [x, dialY, scaleZ]);
  const steel = cel(palette.steel);
  const paint = cel(housing);
  const rod = createCylinder(0.045, 0.045, beamY - dialY, 10);
  addPart(dial, rod, steel, [0, (beamY - dialY) / 2 + 0.1, 0]);
  const drum = createCylinder(dialRadius + 0.1, dialRadius + 0.1, 0.24, 40);
  addPart(dial, drum, paint).rotation.x = Math.PI / 2;
  const rim = createCylinder(dialRadius + 0.02, dialRadius + 0.02, 0.05, 40);
  const edge = addPart(dial, rim, cel("#8f2a1c"), [0, 0, 0.12]);
  edge.rotation.x = Math.PI / 2;
  const face = createDisc(dialRadius, 44);
  const drawing = createDialFace();
  addDecal(dial, face, flat("#ffffff", { drawing }), [0, 0, 0.152]);
  const cap = createCone(0.16, 0.2, 14);
  addPart(dial, cap, paint, [0, dialRadius + 0.16, 0]);
  addPart(dial, createBox(0.24, 0.16, 0.2, 0.03), paint, [
    0,
    -dialRadius - 0.12,
    0,
  ]);
  for (const part of dial.children) part.castShadow = false;
}

/** On the dial, below the pointer, where it has no marks. */
export function findLampPlace(round: number): FlatPoint {
  const beside = round - (riggedScales.roundCount - 1) / 2;
  return [beside * 0.13, -0.335 + 0.03 * Math.abs(beside)];
}

/** Marks without numbers: a long one for every 500 grams. */
function createDialFace(): Drawing {
  const size = 512;
  return {
    width: size,
    height: size,
    draw(context) {
      context.fillStyle = palette.bone;
      context.fillRect(0, 0, size, size);
      context.translate(size / 2, size / 2);
      context.strokeStyle = palette.ink;
      for (let mark = 0; mark <= 20; mark++) {
        const isLong = mark % 5 === 0;
        const angle = Math.PI * (0.75 + (1.5 * mark) / 20);
        const [x, y] = [Math.cos(angle), Math.sin(angle)];
        context.lineWidth = isLong ? 13 : 6;
        context.beginPath();
        context.moveTo(x * size * 0.46, y * size * 0.46);
        const inner = isLong ? 0.35 : 0.4;
        context.lineTo(x * size * inner, y * size * inner);
        context.stroke();
      }
      // Sockets for the lamps, one for every round that can be won
      context.lineWidth = 5;
      for (let round = 0; round < riggedScales.roundCount; round++) {
        const [x, y] = findLampPlace(round);
        const scale = size / (2 * dialRadius);
        context.beginPath();
        context.arc(x * scale, -y * scale, 0.058 * scale, 0, 7);
        context.fillStyle = "#b9ad92";
        context.fill();
        context.stroke();
      }
    },
  };
}
