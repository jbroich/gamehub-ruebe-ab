import type { Object3D } from "three";
import {
  findYard,
  guardY,
  type Yard,
} from "../../../shared/minigames/floodlight.ts";
import { addCrate, createHazardStripes } from "../district/props.ts";
import { cel, type Drawing, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, addThing, layDown } from "../ink/parts.ts";
import { addStandingBarrel } from "../minigame/hall-props.ts";
import {
  createBlock,
  createBox,
  createCutout,
  createCylinder,
  createPanel,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { measureStencil, writeStencil } from "../shapes/stencil.ts";
import { addTruffleCrate, cartPlace } from "./truffles.ts";

const wallHeight = guardY;
const containerColors = [
  ["#2f6f8a", "#24566c"],
  ["#a63d2a", "#7f2d20"],
  ["#4a7a4c", "#38603b"],
  ["#c08a2c", "#946a21"],
  ["#6b4a86", "#523868"],
  ["#2f6f8a", "#24566c"],
] as const;

/** The yard of somebody who sells truffles and trusts nobody. */
export function buildYard(parent: Object3D, figureCount: number): void {
  const yard = findYard(figureCount);
  const { halfWidth, backZ } = yard;
  const ground = createPanel(60, 40);
  layDown(addPart(parent, ground, cel("#2c3a4c"), [0, 0, 4]));
  addStreet(parent, yard);
  addWall(parent, yard);
  addContainers(parent, yard);
  addStock(parent, yard);
  addCart(parent, yard);
  for (const side of [-1, 1]) {
    addFence(parent, side, yard);
    const x = side * (halfWidth + 1.1);
    addStandingBarrel(parent, [x, 0, backZ + 0.8]);
    addCrate(parent, [x + side * 0.1, 0, backZ + 2.8], 0.95, side * 0.2);
  }
}

/** Behind this line, nobody gets caught anymore. */
function addStreet(yard: Object3D, { halfWidth, safeZ, frontZ }: Yard): void {
  const street = createPanel(60, 14);
  layDown(addDecal(yard, street, flat("#54586a"), [0, 0.005, safeZ + 7]));
  const drawing = createHazardStripes(2 * halfWidth, 0.3, 44);
  const line = createPanel(2 * halfWidth, 0.3);
  const paint = cel("#ffffff", { drawing });
  layDown(addDecal(yard, line, paint, [0, 0.009, safeZ]));
  const arrow = flat(palette.acid);
  for (const x of [-0.68, 0, 0.68].map((share) => share * halfWidth)) {
    const sign = createCutout([
      [-0.16, 0.34],
      [0.16, 0.34],
      [0.16, 0],
      [0.38, 0],
      [0, -0.4],
      [-0.38, 0],
      [-0.16, 0],
    ]);
    layDown(
      addDecal(yard, sign, arrow, [x, 0.012, (safeZ + frontZ) / 2 + 0.1]),
    );
  }
}

function addWall(yard: Object3D, { backZ }: Yard): void {
  const z = backZ - 0.95;
  const wall = createBox(26, wallHeight, 1, 0.03);
  addPart(yard, wall, cel("#6a4038"), [0, wallHeight / 2, z]);
  const bricks = createPanel(26, wallHeight);
  const paint = cel("#ffffff", { drawing: createBricks() });
  addDecal(yard, bricks, paint, [0, wallHeight / 2, z + 0.505]);
  const top = createBox(26.2, 0.14, 1.16, 0.03);
  addPart(yard, top, cel("#8d8375"), [0, wallHeight - 0.07, z]);
  const sky = createPanel(60, 16);
  addDecal(yard, sky, flat("#141b30"), [0, 9, z - 4]);
  for (const x of [-7.6, -5.1, 4.6, 7]) {
    const width = 2 + (Math.abs(x * 10) % 9) / 6;
    const house = createPanel(width, 2.6 + (Math.abs(x * 7) % 5) / 3);
    addDecal(yard, house, flat("#1f2742"), [x, wallHeight + 0.9, z - 3.6]);
    for (const side of [-0.4, 0.35]) {
      const window = createPanel(0.28, 0.34);
      const place = [x + side, wallHeight + 1.2, z - 3.5] as const;
      addDecal(yard, window, flat("#e6a33a"), place);
    }
  }
}

function createBricks(): Drawing {
  const [width, height] = [2048, 185];
  return {
    width,
    height,
    draw(context) {
      const random = createRandom(3);
      context.fillStyle = "#6a4038";
      context.fillRect(0, 0, width, height);
      const [brick, row] = [44, 18.5];
      for (let index = 0; index < 150; index++) {
        const line = Math.floor(random.between(0, 10));
        const column = Math.floor(random.between(0, width / brick));
        context.fillStyle = random.pick(["#7b4c41", "#5a352f"]);
        const shift = line % 2 === 0 ? 0 : brick / 2;
        context.fillRect(column * brick + shift, line * row, brick, row);
      }
      context.fillStyle = "#4a2b28";
      for (let line = 0; line <= 10; line++) {
        context.fillRect(0, line * row - 1, width, 2);
      }
      const text = "EDELPILZE TRAUDL";
      const size = 74;
      context.fillStyle = "#e9dcc0";
      const board = measureStencil(text, size) + 60;
      context.fillRect(width / 2 - board / 2, 42, board, 106);
      context.strokeStyle = "#8c2f22";
      const place = { x: width / 2, y: 58, height: size };
      writeStencil(context, text, place);
    },
  };
}

function addContainers(yard: Object3D, { containers }: Yard): void {
  containers.forEach((place, index) => {
    const { x, z, halfWidth: half, halfDepth, height } = place;
    const [wall, frame] = containerColors[index] ?? containerColors[0];
    const container = addThing(yard, [x, 0, z]);
    const box = createBox(half * 2, height, halfDepth * 2, 0.04);
    addPart(container, box, cel(wall), [0, height / 2, 0]);
    const ribs = Math.round((half * 2) / 0.26);
    for (let rib = 0; rib < ribs; rib++) {
      const bar = createBlock(0.1, height * 0.8, 0.05);
      const at = -half + ((rib + 0.5) * half * 2) / ribs;
      addPart(container, bar, cel(frame), [at, height / 2, halfDepth + 0.02]);
    }
    for (const y of [0.07, height - 0.05]) {
      const beam = createBox(half * 2 + 0.05, 0.14, halfDepth * 2 + 0.05, 0.02);
      addPart(container, beam, cel(frame), [0, y, 0]);
    }
  });
}

/** What all of this is about. There is always more where that came from. */
function addStock(yard: Object3D, { piles }: Yard): void {
  for (const { x, z } of piles) {
    const pile: readonly (readonly [x: number, y: number, z: number])[] = [
      [-0.62, 0, 0.12],
      [0, 0, 0],
      [0.62, 0, 0.1],
      [-0.3, 0.42, 0.02],
      [0.33, 0.42, 0.04],
      [0.02, 0.84, 0],
    ];
    pile.forEach(([aside, y, ahead], index) => {
      const place = [x + aside, y, z - 0.42 + ahead] as const;
      addTruffleCrate(yard, place, ((index * 7) % 5) * 0.05 - 0.1);
    });
  }
}

/** Where the loot goes, next to the fence and always in the picture. */
function addCart(yard: Object3D, { halfWidth }: Yard): void {
  const cart = addThing(yard, [halfWidth + cartPlace.away, 0, cartPlace.z]);
  const bed = createBox(1.5, 0.1, 1, 0.02);
  addPart(cart, bed, cel("#8c5a33"), [0, cartPlace.y - 0.05, 0]);
  for (const x of [-0.5, 0.5]) {
    const wheel = createCylinder(0.2, 0.2, 0.08, 18);
    const part = addPart(cart, wheel, cel("#2a2430"), [x, 0.2, 0.52]);
    part.rotation.x = Math.PI / 2;
  }
  const handle = createCylinder(0.04, 0.04, 1.1, 8);
  const part = addPart(cart, handle, cel("#5a5563"), [0.95, 0.65, 0]);
  part.rotation.z = -0.5;
}

function addFence(
  yard: Object3D,
  side: number,
  { halfWidth, backZ, safeZ }: Yard,
): void {
  const fence = addThing(yard, [side * (halfWidth + 0.35), 0, 0]);
  const steel = cel("#7f8b95");
  const from = backZ - 0.4;
  const length = safeZ - from;
  for (let post = 0; post <= 5; post++) {
    const pole = createCylinder(0.05, 0.05, 1.5, 8);
    addPart(fence, pole, steel, [0, 0.75, from + (post / 5) * length]);
  }
  for (const y of [0.35, 0.8, 1.25]) {
    const wire = createBlock(0.03, 0.03, length);
    addPart(fence, wire, steel, [0, y, from + length / 2]);
  }
}
