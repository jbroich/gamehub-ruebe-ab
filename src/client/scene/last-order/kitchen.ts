import { type Object3D, Vector3 } from "three";
import {
  ingredients,
  type CratePlace,
  type Kitchen,
  lastOrder,
  type Place,
} from "../../../shared/minigames/last-order.ts";
import { bodyRadius } from "../../../shared/movement.ts";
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
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { foodBuilders } from "./food.ts";

const { counter, crate } = lastOrder;
/** Between the crates and the wall behind them. */
const wallGap = 0.12;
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

export function findWall({ halfDepth }: Kitchen): number {
  return -halfDepth - 2 * crate.halfDepth - wallGap;
}

export interface SignPlace {
  readonly at: Vector3;
  /** Around the vertical axis. Those at the sides look into the room. */
  readonly turn: number;
}

/** Above every crate, there is a board with a picture of what is in it. */
export function findSign(kitchen: Kitchen, place: CratePlace): SignPlace {
  if (place.wall === "BACK") {
    const at = new Vector3(place.x, 2.35, findWall(kitchen) + 0.14);
    return { at, turn: 0 };
  }
  const side = Math.sign(place.x);
  const at = new Vector3(place.x + side * 0.25, 2.05, place.z - 0.75);
  return { at, turn: -side * 0.45 };
}

/** The kitchen of the night canteen, five minutes before closing time. */
export function buildKitchen(
  parent: Object3D,
  kitchen: Kitchen,
  /** Of everybody, in the order of their counters. */
  colors: readonly string[],
): void {
  const { halfWidth, halfDepth } = kitchen;
  addShell(parent, kitchen);
  kitchen.crates.forEach((place, kind) => addFoodCrate(parent, place, kind));
  kitchen.counters.forEach((place, position) =>
    addCounter(parent, kitchen, place, colors[position] ?? palette.red),
  );
  const wall = findWall(kitchen);
  for (const x of [-0.5, 0.5]) addPans(parent, x * halfWidth * 0.98, wall);
  for (const x of [-0.42, 0.42]) {
    addHangingLamp(parent, [x * halfWidth, 5.8, -1.4], 0).castShadow = false;
  }
  addStove(parent, -halfWidth - 2.4, wall + 1);
  addStove(parent, halfWidth + 2.4, wall + 1);
  addCrate(parent, [-halfWidth - 1.8, 0, halfDepth - 0.6], 1.15, 0.2);
  addCrate(parent, [-halfWidth - 1.7, 1.15, halfDepth - 0.7], 0.85, -0.2);
  addStandingBarrel(parent, [halfWidth + 1.6, 0, halfDepth - 0.7]);
  addStandingBarrel(parent, [halfWidth + 2.5, 0, halfDepth - 1.2]);
}

function addShell(
  parent: Object3D,
  { halfWidth, halfDepth, crates }: Kitchen,
): void {
  const wallZ = findWall({ halfWidth, halfDepth, crates, counters: [] });
  const [columns, rows] = [28, 14];
  const floor = createPanel(columns * tileSize, rows * tileSize);
  const tiles = cel("#ffffff", { drawing: floorTiles });
  layDown(addPart(parent, floor, tiles, [0, 0, wallZ + rows / 2]));
  const wall = createPanel(32, 8);
  const pattern = cel("#ffffff", { drawing: wallTiles });
  addPart(parent, wall, pattern, [0, 4, wallZ]);
  const skirting = createBox(32, 0.36, 0.16, 0.02);
  addPart(parent, skirting, cel("#4a3038"), [0, 0.18, wallZ + 0.06]);
  const { between } = createRandom(5);
  // Nobody has cleaned up yet, and nobody will.
  for (let stain = 0; stain < 13; stain++) {
    const place = [
      between(-halfWidth, halfWidth),
      0.006,
      between(-halfDepth + 0.6, halfDepth - 1.4),
    ] as const;
    const shape = createDisc(between(0.08, 0.28), 9, between(0, 3));
    const paint = cel(stain % 3 ? "#8a7a55" : "#7a4a34");
    layDown(addDecal(parent, shape, paint, place)).scale.y = 0.55;
  }
}

/** Full to the brim. Nobody ever stands here for nothing. */
function addFoodCrate(
  parent: Object3D,
  { x, z, wall }: CratePlace,
  kind: number,
): void {
  const box = addThing(parent, [x, 0, z]);
  box.rotation.y =
    wall === "BACK" ? 0 : wall === "LEFT" ? Math.PI / 2 : -Math.PI / 2;
  const [width, depth] = [2 * crate.halfWidth, 2 * crate.halfDepth];
  const { height } = crate;
  const wood = cel(palette.palePlank);
  const dark = cel(palette.darkPlank);
  const inside = createBox(width - 0.1, height - 0.12, depth - 0.1, 0.02);
  addPart(box, inside, dark, [0, height / 2 - 0.06, 0]);
  for (const level of [0, 1, 2]) {
    const y = 0.14 + level * 0.27;
    const plank = createBox(width + 0.04, 0.21, 0.07, 0.015);
    addPart(box, plank, wood, [0, y, depth / 2]);
    for (const side of [-1, 1]) {
      const end = createBox(0.07, 0.21, depth, 0.015);
      addPart(box, end, wood, [(side * width) / 2, y, 0]);
    }
  }
  for (const side of [-1, 1]) {
    const post = createBox(0.13, height + 0.04, 0.09, 0.015);
    addPart(box, post, dark, [side * (width / 2 - 0.1), height / 2, depth / 2]);
  }
  const { between } = createRandom(70 + kind);
  const build = foodBuilders[ingredients[kind] ?? "FISH"];
  const across = new Vector3();
  for (const row of [0, 1]) {
    for (let item = 0; item < 3 + row; item++) {
      const along = (item - (2 + row) / 2) * (row ? 0.46 : 0.52);
      across.set(along, 0, row ? 0.2 : -0.2);
      across.applyAxisAngle(up, box.rotation.y);
      // Always with its better side to whoever is looking.
      const food = addThing(parent, [
        x + across.x,
        height + (row ? 0.1 : 0.24),
        z + across.z,
      ]);
      const lean = kind === 5 ? -0.12 : -0.7;
      food.rotation.set(lean + between(-0.1, 0.1), 0, between(-0.35, 0.35));
      food.scale.setScalar(1.12);
      build(food);
    }
  }
}

const up = new Vector3(0, 1, 0);

/** In the color of whoever it belongs to, with a mat in front of it. */
function addCounter(
  parent: Object3D,
  { halfDepth }: Kitchen,
  { x, z }: Place,
  color: string,
): void {
  const table = addThing(parent, [x, 0, z]);
  const [width, depth] = [2 * counter.halfWidth, 2 * counter.halfDepth];
  const body = createBox(width - 0.08, counter.height - 0.1, depth - 0.1, 0.03);
  addPart(table, body, cel(color), [0, counter.height / 2 - 0.05, 0]);
  const top = createBox(width + 0.08, 0.12, depth + 0.08, 0.03);
  addPart(table, top, cel(palette.palePlank), [0, counter.height - 0.06, 0]);
  const reach = lastOrder.serveReach + bodyRadius;
  const edge = createPanel(width + 0.16, reach + 0.16);
  const middle = halfDepth - reach / 2;
  layDown(addDecal(parent, edge, flat(palette.ink), [x, 0.008, middle]));
  const mat = createPanel(width, reach);
  layDown(addDecal(parent, mat, cel(color), [x, 0.012, middle]));
  for (const stripe of [-1, 0, 1]) {
    const line = createPanel(0.1, reach - 0.24);
    const place = [x + stripe * 0.7, 0.016, middle] as const;
    layDown(addDecal(parent, line, flat(palette.bone), place));
  }
}

/** They hang there because nobody has ever washed them. */
function addPans(kitchen: Object3D, x: number, wallZ: number): void {
  const rack = addThing(kitchen, [x, 4.1, wallZ + 0.35]);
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

/** Out of the way, something still boils over. */
function addStove(kitchen: Object3D, x: number, z: number): void {
  const stove = addThing(kitchen, [x, 0, z]);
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
