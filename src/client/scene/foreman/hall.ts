import type { Object3D } from "three";
import { addContainer, addCrate } from "../district/props.ts";
import { cel, type Drawing, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addGroup,
  addPart,
  addThing,
  layDown,
  type Position,
} from "../ink/parts.ts";
import { createTone, giveTone } from "../minigame/emphasis.ts";
import { addHangingLamp, addStandingBarrel } from "../minigame/hall-props.ts";
import {
  createBlock,
  createBox,
  createCylinder,
  createPanel,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import {
  beltEndX,
  beltHalfDepth,
  container,
  floorY,
  wallZ,
} from "./measures.ts";

const hallWidth = 60;
const wallHeight = 14;

/** Only some of the bricks show, as on the outside of the market. */
const brickwork: Drawing = {
  width: 2048,
  height: Math.round((2048 * wallHeight) / hallWidth),
  draw(context) {
    const { width, height } = this;
    const { between, pick } = createRandom(5);
    context.fillStyle = "#8a4a33";
    context.fillRect(0, 0, width, height);
    const rowHeight = 12;
    for (let brick = 0; brick < 420; brick++) {
      const row = Math.floor(between(0, height / rowHeight));
      context.fillStyle = pick(["#7a3f2c", "#7a3f2c", "#9a563c", "#6c3627"]);
      const x = between(0, width);
      context.fillRect(x, row * rowHeight + 1, between(18, 34), rowHeight - 3);
    }
  },
};

const hallTone = createTone("surroundings", "#5d4550");
const wasteTone = createTone("setting", "#96583f");

/** The packing hall around the belt. Nothing in here moves. */
export function buildHall(place: Object3D): void {
  const hall = giveTone(addGroup(place), hallTone);
  const wallY = floorY + wallHeight / 2;
  const wall = createPanel(hallWidth, wallHeight);
  const bricks = cel("#ffffff", { drawing: brickwork });
  addPart(hall, wall, bricks, [0, wallY, wallZ]);
  const floor = createPanel(hallWidth, 40);
  layDown(addPart(hall, floor, cel("#3d6462"), [0, floorY, 8]));
  const skirting = createBox(hallWidth, 0.5, 0.2, 0.02);
  addPart(hall, skirting, cel("#4a3038"), [0, floorY + 0.25, wallZ + 0.1]);
  for (let x = -18.9; x <= 13; x += 6.3) {
    const pillar = createBox(0.6, wallHeight, 0.5, 0.03);
    addPart(hall, pillar, cel("#6b3a30"), [x, wallY, wallZ + 0.25]);
  }
  for (const [x, isOpen] of [
    [-15.7, false],
    [-9.4, true],
    [-3.1, false],
    [3.2, true],
  ] as const) {
    addGate(hall, x, isOpen);
  }
  for (let column = 0; column < 10; column++) {
    // Two of them between two pillars
    const x = Math.floor(column / 2) * 6.3 - 18.8 + (column % 2) * 2.8 + 1.8;
    addWindow(hall, x, 5.2, column);
  }
  addLamp(hall, [-1.4, 6.4, -3.6]);
  addLamp(hall, [-8, 6.4, -3.2]);
  addStores(hall);
  addWaste(giveTone(addGroup(place), wasteTone));
}

/** Trucks wait behind some of them, with their lights on. */
function addGate(hall: Object3D, x: number, isOpen: boolean): void {
  const gate = addThing(hall, [x, floorY, wallZ + 0.06]);
  const [width, height] = [4, 4.4];
  addPart(
    gate,
    createBox(width + 0.5, height + 0.3, 0.2, 0.03),
    cel("#2a1c26"),
    [0, height / 2, 0],
  );
  if (!isOpen) {
    for (let slat = 0; slat < 9; slat++) {
      const color = slat % 2 ? "#8fa3a0" : "#a3b5ae";
      const y = 0.24 + slat * 0.485;
      addPart(gate, createBlock(width, 0.46, 0.12), cel(color), [0, y, 0.12]);
    }
    return;
  }
  // A part of its own, because the shadows of the wall would show on a decal.
  const glow = addPart(gate, createPanel(width, height), flat("#f0b02c"), [
    0,
    height / 2,
    0.12,
  ]);
  glow.castShadow = false;
  for (const [side, size, y] of [
    [-1.1, 1.3, 0.65],
    [0.5, 1.6, 0.8],
    [-0.9, 0.9, 1.75],
  ] as const) {
    const stack = createPanel(size, size);
    addDecal(gate, stack, flat("#6a2f22"), [side, y, 0.14]);
  }
  for (let slat = 0; slat < 2; slat++) {
    const y = height - 0.24 - slat * 0.485;
    const color = slat % 2 ? "#8fa3a0" : "#a3b5ae";
    addPart(gate, createBlock(width, 0.46, 0.14), cel(color), [0, y, 0.14]);
  }
}

/** It is late, and not everybody has gone home. */
function addWindow(hall: Object3D, x: number, y: number, column: number): void {
  const frame = createPanel(2.1, 1.7);
  addDecal(hall, frame, flat(palette.ink), [x, y, wallZ + 0.02]);
  for (const [side, row] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ] as const) {
    const isBright = (column * 5 + side + row * 3) % 4 === 0;
    const pane = flat(isBright ? "#ffb43a" : palette.sunset);
    addPart(hall, createPanel(0.9, 0.7), pane, [
      x + side * 0.5,
      y + row * 0.39,
      wallZ + 0.04,
    ]).castShadow = false;
  }
}

/** Its cable would throw a scratch of shadow across the whole wall. */
function addLamp(hall: Object3D, position: Position): void {
  addHangingLamp(hall, position, floorY).castShadow = false;
}

/** What is still to be packed tonight. Only behind the belt, where nobody runs. */
function addStores(hall: Object3D): void {
  for (const [x, height, z, size, turn] of [
    [-4.4, 0, -5.6, 1.4, 0.1],
    [-2.9, 0, -5.9, 1.4, -0.15],
    [-3.7, 1.4, -5.8, 1.2, 0.35],
    [5.9, 0, -5.9, 1.4, 0.2],
    [7.6, 0, -5.7, 1.4, -0.1],
    [6.8, 1.4, -5.8, 1.15, 0.4],
  ] as const) {
    addCrate(hall, [x, floorY + height, z], size, turn);
  }
  for (const [x, z] of [
    [0.3, -5.8],
    [1.2, -6.3],
    [9.6, -4.6],
  ] as const) {
    addStandingBarrel(hall, [x, floorY, z]);
  }
  addContainer(hall, [13.4, floorY, -5.4], 5.4, [palette.teal, "#25606f"]);
}

/** An open container at the end of the belt, already full of better times. */
function addWaste(hall: Object3D): void {
  const { fromX, toX, top, filling } = container;
  const width = toX - fromX;
  const x = (fromX + toX) / 2;
  const depth = 2 * beltHalfDepth + 0.9;
  const height = top - floorY;
  const box = addThing(hall, [x, floorY, 0]);
  const paint = cel(palette.rust);
  const thickness = 0.16;
  for (const side of [-1, 1]) {
    const long = createBlock(width, height, thickness);
    addPart(box, long, paint, [0, height / 2, (side * depth) / 2]);
    const short = createBlock(thickness, height, depth);
    addPart(box, short, paint, [(side * width) / 2, height / 2, 0]);
    const edge = createBox(width + 0.3, 0.16, 0.3, 0.03);
    addPart(box, edge, cel(palette.darkRust), [0, height, (side * depth) / 2]);
    const lip = createBox(0.3, 0.16, depth + 0.3, 0.03);
    addPart(box, lip, cel(palette.darkRust), [(side * width) / 2, height, 0]);
  }
  for (let rib = 0; rib < 7; rib++) {
    const post = createBlock(0.16, height - 0.1, 0.12);
    addPart(box, post, cel(palette.darkRust), [
      -width / 2 + ((rib + 0.5) * width) / 7,
      height / 2,
      depth / 2 + 0.1,
    ]);
  }
  const { between, pick } = createRandom(77);
  const colors = [palette.plank, palette.palePlank, palette.sand, "#b37c40"];
  const heap = createBlock(width - 0.2, 0.2, depth - 0.2);
  addPart(hall, heap, cel(palette.oldWood), [x, filling - 0.2, 0]);
  for (let piece = 0; piece < 60; piece++) {
    const size = between(0.35, 0.95);
    const thing = addThing(hall, [
      between(fromX + 0.6, toX - 0.5),
      filling + between(-0.25, 0.12),
      between(-depth / 2 + 0.5, depth / 2 - 0.5),
    ]);
    thing.rotation.set(between(-0.6, 0.6), between(0, 3), between(-0.6, 0.6));
    const isBoard = piece % 3 > 0;
    const shape = isBoard
      ? createBlock(size * 1.5, 0.08, 0.26)
      : createBlock(size * 0.7, size * 0.55, size * 0.6);
    addPart(thing, shape, cel(pick(colors)));
  }
  // The belt ends in the air, right above the container.
  const roller = createCylinder(0.22, 0.22, 2 * beltHalfDepth + 0.3, 20);
  const end = addPart(hall, roller, cel(palette.iron), [beltEndX, -0.24, 0]);
  end.rotation.x = Math.PI / 2;
}
