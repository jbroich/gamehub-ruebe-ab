import type { Object3D } from "three";
import { createGround } from "../../../shared/minigames/undercover.ts";
import { addCrate, addLamp, addLightOnGround } from "../district/props.ts";
import {
  addAwning,
  addBulbs,
  addDisplay,
  addHandCart,
  addHangings,
  createPutter,
  type Ware,
} from "../district/stock.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addPart,
  addRod,
  addThing,
  layDown,
  type Position,
  toVector,
} from "../ink/parts.ts";
import { addStandingBarrel } from "../minigame/hall-props.ts";
import { addSunset } from "../minigame/yard-props.ts";
import {
  createBox,
  createCutout,
  createCylinder,
  createDisc,
  createPanel,
  createRing,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { findHouseZ, windowSize, windowY } from "./measures.ts";

/** A square behind the market, where everybody knows everybody. Usually. */
export function buildSquare(square: Object3D, figureCount: number): void {
  const { halfWidth, halfDepth, obstacles } = createGround(figureCount);
  const houseZ = findHouseZ(figureCount);
  addSunset(square, { backZ: houseZ - 9 });
  buildPavement(square, halfWidth, halfDepth);
  buildHouses(square, houseZ, halfWidth);
  const [well, left, right] = obstacles;
  if (well) buildWell(square, [well.x, 0, well.z], well.halfWidth);
  if (left)
    buildTable(square, left, ["POTATO", "CABBAGE", "CARROT"], "#c9402a");
  if (right) buildTable(square, right, ["TOMATO", "ONION", "MELON"], "#2f7f92");
  buildEdges(square, halfWidth, halfDepth);
  addBulbs(
    square,
    [-halfWidth - 0.6, 4.3, houseZ + 0.7],
    [-windowSize.width, 4.9, houseZ + 0.2],
    0.3,
    8,
  );
  addBulbs(
    square,
    [windowSize.width, 4.9, houseZ + 0.2],
    [halfWidth + 0.6, 4.3, houseZ + 0.7],
    0.3,
    8,
  );
  for (const side of [-1, 1]) {
    addLamp(square, side * (halfWidth + 0.7), houseZ + 1);
  }
  addLightOnGround(
    square,
    [0, 0.008, 0.4],
    halfWidth * 0.86,
    0.52,
    palette.lampLight,
    0.16,
  );
}

function buildPavement(
  square: Object3D,
  halfWidth: number,
  halfDepth: number,
): void {
  const street = createPanel(90, 60);
  layDown(addPart(square, street, cel("#41677a"), [0, 0, 14]));
  const pavement = createPanel(2 * halfWidth + 0.5, 2 * halfDepth + 0.5);
  layDown(addDecal(square, pavement, cel("#58808c"), [0, 0.003, 0]));
  const { between, pick } = createRandom(52);
  for (let stone = 0; stone < 90; stone++) {
    const width = between(0.3, 0.55);
    const depth = between(0.16, 0.26);
    const corners: FlatPoint[] = [
      [-width / 2, -depth / 2],
      [width / 2 - 0.05, -depth / 2],
      [width / 2, depth / 2 - 0.04],
      [-width / 2 + 0.05, depth / 2],
    ];
    const place = [
      between(-halfWidth, halfWidth),
      0.006,
      between(-halfDepth, halfDepth),
    ] as const;
    const color = pick(["#658d98", "#4c737f", "#5f8792"]);
    layDown(addDecal(square, createCutout(corners), cel(color), place));
  }
  // The gutter all around says where the square ends.
  const curb = cel("#c3cbbd");
  for (const side of [-1, 1]) {
    const long = createBox(2 * halfWidth + 0.6, 0.12, 0.22, 0.02);
    addPart(square, long, curb, [0, 0.05, side * (halfDepth + 0.16)]);
    const short = createBox(0.22, 0.12, 2 * halfDepth + 0.5, 0.02);
    addPart(square, short, curb, [side * (halfWidth + 0.16), 0.05, 0]);
  }
}

/** Three narrow houses that lean on each other. */
function buildHouses(
  square: Object3D,
  houseZ: number,
  halfWidth: number,
): void {
  const width = Math.max(5.6, (2 * halfWidth + 5) / 3);
  buildHouse(square, [0, 0, houseZ], width, 5.6, "#8c4a34", false);
  buildHouse(square, [-width, 0, houseZ - 0.15], width, 5.1, "#5f7d80", true);
  buildHouse(square, [width, 0, houseZ - 0.15], width, 5.3, "#a8743a", true);
  const frame = addThing(square, [0, windowY, houseZ]);
  const wood = cel(palette.bone);
  const { width: across, height } = windowSize;
  for (const side of [-1, 1]) {
    const post = createBox(0.16, height + 0.3, 0.14, 0.02);
    addPart(frame, post, wood, [side * (across / 2 + 0.08), 0, 0.05]);
    const rail = createBox(across + 0.5, 0.16, 0.2, 0.02);
    addPart(frame, rail, wood, [0, side * (height / 2 + 0.08), 0.07]);
  }
  // Dark, as long as nobody is at home
  const hole = createPanel(across, height);
  addDecal(frame, hole, flat("#2a1c26"), [0, 0, 0.02]);
  const box = createBox(across + 0.2, 0.26, 0.34, 0.02);
  addPart(frame, box, cel(palette.rust), [0, -height / 2 - 0.26, 0.22]);
}

function buildHouse(
  square: Object3D,
  [x, y, z]: Position,
  width: number,
  height: number,
  color: string,
  hasWindows: boolean,
): void {
  const house = addThing(square, [x, y, z]);
  const wall = createBox(width - 0.06, height, 2, 0.03);
  addPart(house, wall, cel(color), [0, height / 2, -1]);
  const eaves = createBox(width + 0.3, 0.26, 2.6, 0.03);
  addPart(house, eaves, cel("#3a2430"), [0, height + 0.1, -0.9]);
  const base = createBox(width - 0.02, 0.5, 0.12, 0.02);
  addPart(house, base, cel("#5a4a50"), [0, 0.25, 0.02]);
  const { between } = createRandom(Math.round(x * 7) + 71);
  for (let brick = 0; brick < 24; brick++) {
    const place = [
      between(-width / 2 + 0.4, width / 2 - 0.4),
      between(0.8, height - 0.4),
      0.006,
    ] as const;
    if (!hasWindows && Math.abs(place[0]) < 1.7 && place[1] > 1.8) continue;
    const stroke = createPanel(between(0.24, 0.5), 0.06);
    addDecal(house, stroke, flat("#4d2a26", { opacity: 0.45 }), place);
  }
  const door = createBox(1.05, 1.9, 0.1, 0.02);
  const doorX = hasWindows ? Math.sign(-x) * width * 0.26 : -width * 0.3;
  addPart(house, door, cel("#4a2f3c"), [doorX, 0.95, 0.03]);
  if (!hasWindows) return;
  const lit = x < 0;
  for (const side of [-1, 1]) {
    const place = [side * width * 0.24, height * 0.62, 0.03] as const;
    addPart(house, createBox(1.25, 1.35, 0.08, 0.02), cel(palette.bone), place);
    const isLit = lit === side < 0;
    const color = isLit ? palette.windowLight : "#2a3440";
    const glass = createPanel(1.02, 1.12);
    addDecal(house, glass, flat(color), [place[0], place[1], 0.075]);
    for (const [barWidth, barHeight] of [
      [0.06, 1.12],
      [1.02, 0.06],
    ] as const) {
      const bar = createPanel(barWidth, barHeight);
      const paint = flat(palette.bone);
      addDecal(house, bar, paint, [place[0], place[1], 0.08]);
    }
  }
  const awningX = Math.sign(x) * width * 0.12;
  const stripes = [lit ? "#c9402a" : "#2f7f92", palette.bone] as const;
  addAwning(house, [awningX, 2.5, 0.05], stripes, 2.4, 0.9, 0.42);
  addHangings(house, [awningX - 1.1, 2.12, 0.75], 2.2, [
    "SAUSAGE",
    "GARLIC",
    "LANTERN",
    "GARLIC",
  ]);
}

function buildWell(square: Object3D, place: Position, radius: number): void {
  const well = addThing(square, place);
  const stone = cel("#a9b7b0");
  const [wide, deep] = [radius * 0.98, 0.82];
  const wall = createCylinder(wide, wide * 1.04, 0.72, 26);
  addPart(well, wall, stone, [0, 0.36, 0]).scale.z = deep;
  const rim = createRing(wide * 0.94, 0.1, 8, 26);
  const edge = addPart(well, rim, cel("#c3cbbd"), [0, 0.74, 0]);
  edge.rotation.x = Math.PI / 2;
  edge.scale.y = deep;
  const water = createDisc(wide * 0.86, 26);
  const surface = layDown(addDecal(well, water, flat("#2f7f92"), [0, 0.75, 0]));
  surface.scale.y = deep;
  const pillar = createCylinder(0.13, 0.2, 1, 12);
  addPart(well, pillar, stone, [0, 1, 0]);
  const bowl = createCylinder(0.36, 0.16, 0.2, 18);
  addPart(well, bowl, cel("#c3cbbd"), [0, 1.52, 0]);
}

/** Without a roof, or it would hide whoever is behind it. */
function buildTable(
  square: Object3D,
  box: { x: number; z: number; halfWidth: number; halfDepth: number },
  goods: readonly Ware[],
  color: string,
): void {
  const table = addThing(square, [box.x, 0, box.z]);
  const [width, depth] = [2 * box.halfWidth, 2 * box.halfDepth];
  const wood = cel(palette.oldWood);
  addPart(table, createBox(width, 0.56, depth, 0.02), wood, [0, 0.28, 0]);
  const cloth = createBox(width + 0.08, 0.34, 0.06, 0.02);
  addPart(table, cloth, cel(color), [0, 0.44, depth / 2 + 0.01]);
  const step = width / goods.length;
  goods.forEach((ware, index) => {
    const x = (index + 0.5) * step - width / 2;
    addDisplay(table, [x, 0.58, 0], ware, step - 0.08, 0.3);
  });
}

/** Everything that is around the square and nobody can walk through. */
function buildEdges(
  square: Object3D,
  halfWidth: number,
  halfDepth: number,
): void {
  const put = createPutter(square, 3);
  const beyond = halfWidth + 1.35;
  addCrate(square, [-beyond, 0, 0.6], 0.95, 0.2);
  addCrate(square, [-beyond - 0.1, 0.95, 0.6], 0.7, -0.2, palette.palePlank);
  addCrate(square, [beyond, 0, -0.9], 0.95, -0.25);
  addStandingBarrel(square, [-beyond, 0, -1.6]);
  addStandingBarrel(square, [beyond, 0, 0.7]);
  addStandingBarrel(square, [beyond + 0.5, 0, 1.7]);
  addHandCart(put, [-beyond - 0.3, 0, halfDepth - 0.6], 1.3, "SACKS");
  addHandCart(put, [beyond + 0.4, 0, halfDepth - 0.3], 1.9, "CABBAGE");
  const iron = cel(palette.iron);
  const count = Math.round(halfWidth / 1.6);
  for (let post = -count; post <= count; post++) {
    const x = (post / count) * halfWidth;
    const bollard = addThing(square, [x, 0, halfDepth + 0.5]);
    addPart(bollard, createCylinder(0.09, 0.11, 0.42, 10), iron, [0, 0.21, 0]);
    if (post === count) continue;
    const next = halfWidth / count;
    const from = toVector([0, 0.34, 0]);
    addRod(bollard, from, toVector([next, 0.34, 0]), 0.022, iron);
  }
}
