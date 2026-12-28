import { type Object3D, Vector3 } from "three";
import {
  counters,
  hatches,
  ingredients,
  lastOrder,
  type Place,
} from "../../../shared/minigames/last-order.ts";
import { addCrate } from "../district/props.ts";
import { cel, type Drawing, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, addRod, addThing, layDown } from "../ink/parts.ts";
import { addHangingLamp, addStandingBarrel } from "../minigame/hall-props.ts";
import {
  createBox,
  createCylinder,
  createDisc,
  createPanel,
  createRing,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { addFoodSign } from "./food.ts";

const { halfWidth, halfDepth, counter } = lastOrder;
export const wallZ = -4.1;
const tileSize = 1;

const floorTiles: Drawing = {
  width: 1024,
  height: 512,
  draw(context) {
    const { width, height } = this;
    const [columns, rows] = [28, 14];
    const [wide, deep] = [width / columns, height / rows];
    for (let column = 0; column < columns; column++) {
      for (let row = 0; row < rows; row++) {
        const isDark = (column + row) % 2 === 0;
        const isWorn = (column * 7 + row * 13) % 11 === 0;
        context.fillStyle = isDark
          ? isWorn
            ? "#4d6f72"
            : "#45666b"
          : isWorn
            ? "#c9bf9b"
            : "#d8cfae";
        context.fillRect(column * wide, row * deep, wide + 1, deep + 1);
      }
    }
  },
};

const wallTiles: Drawing = {
  width: 2048,
  height: 512,
  draw(context) {
    const { width, height } = this;
    const { between, pick } = createRandom(12);
    context.fillStyle = "#c9d8c8";
    context.fillRect(0, 0, width, height);
    const size = 32;
    context.fillStyle = "#a9bdb0";
    for (let x = 0; x < width; x += size) context.fillRect(x, 0, 2, height);
    for (let y = 0; y < height; y += size) context.fillRect(0, y, width, 2);
    for (let tile = 0; tile < 70; tile++) {
      context.fillStyle = pick(["#b9cdbf", "#dbe6d6", "#9fb8ab"]);
      const x = Math.floor(between(0, width / size)) * size;
      const y = Math.floor(between(0, height / size)) * size;
      context.fillRect(x + 2, y + 2, size - 2, size - 2);
    }
    context.fillStyle = "#c9402a";
    context.fillRect(0, height * 0.52, width, size * 0.5);
  },
};

/** Where whoever rings the bell looks. The bells swing, so they are pieces. */
export function findBellPlace({ x, z }: Place): Vector3 {
  return new Vector3(x + Math.sign(x) * 0.35, 3.1, z);
}

/** The kitchen of the night canteen, five minutes before closing time. */
export function buildKitchen(kitchen: Object3D): void {
  addShell(kitchen);
  counters.forEach((place, kind) => {
    const isAtWall = place.z < -2;
    addCounter(kitchen, place, isAtWall);
    const ingredient = ingredients[kind];
    if (!ingredient) return;
    const back = wallZ + 0.12;
    if (isAtWall) addFoodSign(kitchen, ingredient, [place.x, 2.35, back]);
    else {
      const front = place.z + counter.halfDepth + 0.06;
      addFoodSign(kitchen, ingredient, [place.x, 0.46, front]);
    }
  });
  for (const hatch of hatches) addHatch(kitchen, hatch);
  for (const x of [-2.5, 0, 2.5]) addPans(kitchen, x);
  for (const x of [-2.6, 2.6]) {
    addHangingLamp(kitchen, [x, 5.6, -1.6], 0).castShadow = false;
  }
  addStove(kitchen, -halfWidth - 2);
  addStove(kitchen, halfWidth + 2);
  addCrate(kitchen, [-halfWidth - 1.6, 0, 2.7], 1.15, 0.2);
  addCrate(kitchen, [-halfWidth - 1.5, 1.15, 2.6], 0.85, -0.2);
  addStandingBarrel(kitchen, [halfWidth + 1.4, 0, 2.6]);
  addStandingBarrel(kitchen, [halfWidth + 2.3, 0, 2.1]);
}

function addShell(kitchen: Object3D): void {
  const floor = createPanel(28 * tileSize, 14 * tileSize);
  const tiles = cel("#ffffff", { drawing: floorTiles });
  layDown(addPart(kitchen, floor, tiles, [0, 0, 2.6]));
  const wall = createPanel(32, 8);
  const pattern = cel("#ffffff", { drawing: wallTiles });
  addPart(kitchen, wall, pattern, [0, 4, wallZ]);
  const skirting = createBox(32, 0.36, 0.16, 0.02);
  addPart(kitchen, skirting, cel("#4a3038"), [0, 0.18, wallZ + 0.06]);
  const { between } = createRandom(5);
  // Nobody has cleaned up yet, and nobody will.
  for (let stain = 0; stain < 13; stain++) {
    const place = [
      between(-halfWidth, halfWidth),
      0.006,
      between(-halfDepth + 1, halfDepth),
    ] as const;
    const shape = createDisc(between(0.08, 0.28), 9, between(0, 3));
    const paint = cel(stain % 3 ? "#8a7a55" : "#7a4a34");
    layDown(addDecal(kitchen, shape, paint, place)).scale.y = 0.55;
  }
  const edge = createBox(2 * halfWidth + 0.6, 0.16, 0.22, 0.03);
  addPart(kitchen, edge, cel(palette.red), [0, 0.06, halfDepth + 0.14]);
}

function addCounter(
  kitchen: Object3D,
  { x, z }: Place,
  isAtWall: boolean,
): void {
  const table = addThing(kitchen, [x, 0, z]);
  const [width, depth] = [2 * counter.halfWidth, 2 * counter.halfDepth];
  const body = createBox(width - 0.1, counter.height - 0.1, depth - 0.1, 0.03);
  const color = isAtWall ? "#3f7f8c" : "#8c4a35";
  addPart(table, body, cel(color), [0, counter.height / 2 - 0.05, 0]);
  const top = createBox(width + 0.08, 0.12, depth + 0.08, 0.03);
  addPart(table, top, cel(palette.palePlank), [0, counter.height - 0.06, 0]);
  if (!isAtWall) return;
  for (const side of [-1, 1]) {
    const door = createBox(width / 2 - 0.16, 0.56, 0.04, 0.02);
    const front = depth / 2 - 0.04;
    const place = [(side * width) / 4, 0.42, front] as const;
    addPart(table, door, cel("#326873"), place);
    const knob = createCylinder(0.035, 0.035, 0.06, 10);
    addPart(table, knob, cel(palette.acid), [
      side * 0.1,
      0.52,
      front + 0.04,
    ]).rotation.x = Math.PI / 2;
  }
}

/** Light, a shelf and a bell. On the other side, somebody taps their foot. */
function addHatch(kitchen: Object3D, { x, z }: Place): void {
  const side = Math.sign(x);
  const hatch = addThing(kitchen, [x + side * 0.42, 0, z]);
  const wood = cel(palette.red);
  const [height, width] = [2.5, 2.3];
  for (const end of [-1, 1]) {
    const post = createBox(0.3, height, 0.24, 0.03);
    addPart(hatch, post, wood, [0, height / 2, (end * width) / 2]);
  }
  addPart(hatch, createBox(0.42, 0.34, width + 0.5, 0.04), wood, [
    0,
    height,
    0,
  ]);
  const shelf = createBox(0.6, 0.12, width - 0.1, 0.03);
  addPart(hatch, shelf, cel(palette.palePlank), [0, 0.95, 0]);
  const below = createBox(0.24, 0.95, width - 0.1, 0.03);
  addPart(hatch, below, cel("#9a2f1e"), [0, 0.47, 0]);
  const light = createPanel(width - 0.2, height - 1.1);
  const pane = addPart(hatch, light, flat(palette.windowLight), [
    side * 0.13,
    1.66,
    0,
  ]);
  pane.rotation.y = -side * (Math.PI / 2);
  pane.castShadow = false;
  // Two of the waiters, who have had better nights.
  for (const [offset, size] of [
    [-0.45, 1],
    [0.42, 0.82],
  ] as const) {
    const shadow = createDisc(0.27 * size, 18);
    const head = addDecal(hatch, shadow, flat("#8a4a1c"), [
      side * 0.12,
      1.5 + 0.2 * size,
      offset,
    ]);
    head.rotation.y = -side * (Math.PI / 2);
    const body = createPanel(0.7 * size, 0.62 * size);
    const chest = addDecal(hatch, body, flat("#8a4a1c"), [
      side * 0.12,
      1.28,
      offset,
    ]);
    chest.rotation.y = -side * (Math.PI / 2);
  }
  const ring = createRing(lastOrder.serveReach, 0.05, 4, 40);
  const paint = flat(palette.acid);
  layDown(addDecal(kitchen, ring, paint, [x, 0.012, z])).scale.z = 0.05;
}

/** They hang there because nobody has ever washed them. */
function addPans(kitchen: Object3D, x: number): void {
  const rack = addThing(kitchen, [x, 3.75, wallZ + 0.35]);
  const iron = cel(palette.iron);
  addPart(rack, createBox(1.9, 0.07, 0.07, 0.01), iron);
  for (let pan = 0; pan < 3; pan++) {
    const at = (pan - 1) * 0.62;
    const size = 0.2 + ((pan * 2) % 3) * 0.05;
    addRod(rack, new Vector3(at, 0, 0), new Vector3(at, -0.42, 0), 0.026, iron);
    const color = pan % 2 ? "#b8622e" : "#59656c";
    const body = createCylinder(size, size * 0.85, 0.12, 22);
    addPart(rack, body, cel(color), [at, -0.42 - size, 0]).rotation.x =
      Math.PI / 2;
  }
}

/** Behind the hatches, something still boils over. */
function addStove(kitchen: Object3D, x: number): void {
  const stove = addThing(kitchen, [x, 0, -3.1]);
  addPart(stove, createBox(1.8, 1.05, 1.1, 0.04), cel("#d9dccb"), [0, 0.52, 0]);
  addPart(
    stove,
    createBox(1.9, 0.1, 1.2, 0.03),
    cel(palette.iron),
    [0, 1.08, 0],
  );
  const oven = createBox(1.2, 0.5, 0.04, 0.02);
  addPart(stove, oven, cel("#2a1c26"), [0, 0.45, 0.56]);
  addDecal(stove, createPanel(0.9, 0.28), flat(palette.fire), [0, 0.45, 0.585]);
  const pot = createCylinder(0.42, 0.38, 0.55, 26);
  addPart(stove, pot, cel("#7f949a"), [0, 1.4, 0]);
  addPart(
    stove,
    createCylinder(0.45, 0.45, 0.06, 26),
    cel("#a9bcc0"),
    [0.05, 1.71, 0],
  ).rotation.z = 0.12;
}
