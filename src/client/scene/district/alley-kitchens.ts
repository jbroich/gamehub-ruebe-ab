import type { Object3D } from "three";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addGroup,
  addPart,
  layDown,
  type Position,
} from "../ink/parts.ts";
import {
  createBall,
  createBlock,
  createCone,
  createCylinder,
  createDisc,
  createPanel,
} from "../shapes/geometries.ts";
import { cardboard } from "./market-goods.ts";
import {
  addBooth,
  addBulbs,
  addDisplay,
  addHangings,
  addPalletLoad,
  addTinWall,
  type Hanging,
  type Putter,
  type Ware,
} from "./stock.ts";

interface Stock {
  readonly x: number;
  readonly z: number;
  /** The other half of the counter has a poster. */
  readonly displaysAt: number;
  readonly wares: readonly [Ware, Ware];
  /** Left and right of whoever sells */
  readonly hangings: readonly [readonly Hanging[], readonly Hanging[]];
}

/** What the stalls of `food-alley.ts` are full of */
const stocks: readonly Stock[] = [
  {
    x: -8.2,
    z: 14.7,
    displaysAt: 0.5,
    wares: ["CABBAGE", "TOMATO"],
    hangings: [["PAN", "GARLIC", "PAN"], ["SAUSAGE"]],
  },
  {
    x: -4.7,
    z: 14.4,
    displaysAt: -0.6,
    wares: ["ONION", "CARROT"],
    hangings: [["SAUSAGE", "HAM", "SAUSAGE"], ["HAM"]],
  },
  {
    x: 4.5,
    z: 14.4,
    displaysAt: -0.45,
    wares: ["TOMATO", "MELON"],
    hangings: [["FISH", "FISH", "GARLIC"], ["FISH"]],
  },
  {
    x: 8,
    z: 14.7,
    displaysAt: -0.5,
    wares: ["POTATO", "CARROT"],
    hangings: [["GARLIC", "PAN", "SAUSAGE"], ["PAN"]],
  },
];

/** Kitchens, tables and smoke. The menu is whoever was too slow. */
export function fillFoodAlley(put: Putter): void {
  for (const { x, z, displaysAt, wares, hangings } of stocks) {
    const extras = put([x, 0, z]);
    addHangings(extras, [-1.15, 1.86, 0.62], 1.05, hangings[0]);
    addHangings(extras, [0.7, 1.86, 0.62], 0.45, hangings[1]);
    wares.forEach((ware, index) => {
      const place = displaysAt + (index - 0.5) * 0.66;
      const stand = createBlock(0.6, 0.34, 0.4);
      addPart(extras, stand, cel("#4f3826"), [place, 0.17, 0.68]);
      addDisplay(extras, [place, 0.34, 0.72], ware, 0.6, 0.45);
    });
  }
  addKitchen(put, [-8.3, 0, 12.98], 3.1, 2.75, ["#4a3040", "#3f2a38"]);
  addKitchen(put, [-4.75, 0, 12.95], 3, 3.1, ["#33424a", "#2b383f"]);
  addKitchen(put, [4.6, 0, 12.95], 3, 3.05, ["#4a3428", "#3f2c22"]);
  addKitchen(put, [8, 0, 12.98], 3.1, 2.8, ["#3a3a52", "#313146"]);

  addBooth(put, [-9.15, 0, 22.95], 0.05, {
    width: 2.3,
    colors: ["#7c3428", "#8f8570"],
    displays: ["FISH", "POTATO", "FISH"],
    hangings: ["LANTERN", "FISH", "SAUSAGE", "LANTERN"],
  });
  addBooth(put, [7.42, 0, 22.95], -0.05, {
    width: 1.6,
    colors: ["#2d5a63", "#8f8570"],
    displays: ["ONION", "CABBAGE", "MELON"],
    hangings: ["LANTERN", "GARLIC", "PAN", "LANTERN"],
  });
  addLongTable(put, [-3.6, 0, 22.7]);
  addLongTable(put, [3.4, 0, 22.7]);
  addGrill(put, [0, 0, 22.4]);
  addPalletLoad(put, [-6, 0, 22.6], 0.2, 2, cardboard, "POTATO");
  addPalletLoad(put, [9.6, 0, 22.7], -0.15, 2, cardboard, "CARROT");
  const lights = put([0, 0, 0]);
  for (const x of [-10.4, -5.2, 0, 5.2, 10.4]) {
    const pole = createBlock(0.08, 2.5, 0.08);
    addPart(lights, pole, cel(palette.iron), [x, 1.25, 23.6]);
  }
  for (const x of [-10.4, -5.2, 0, 5.2]) {
    addBulbs(lights, [x, 2.45, 23.6], [x + 5.2, 2.45, 23.6], 0.25, 8);
  }
}

/** Behind the stalls, where the light never goes out */
function addKitchen(
  put: Putter,
  position: Position,
  width: number,
  height: number,
  colors: readonly [string, string],
): void {
  const kitchen = put(position);
  const iron = cel(palette.iron);
  const wall = createBlock(width, height, 0.8);
  addPart(kitchen, wall, cel(colors[1]), [0, height / 2, -0.05]);
  addTinWall(kitchen, [0, 0, 0.36], width, height, colors);
  // From the market, one looks down on the roofs.
  const sheets = 8;
  const step = (width + 0.3) / sheets;
  for (let sheet = 0; sheet < sheets; sheet++) {
    const tin = createBlock(step, 0.1, 1.2);
    const x = (sheet + 0.5) * step - (width + 0.3) / 2;
    const y = height + 0.06 + (sheet % 2) * 0.04;
    addPart(kitchen, tin, cel(sheet % 2 ? "#6b5148" : "#5a433c"), [x, y, 0]);
  }
  for (const side of [-1, 1]) {
    const x = side * width * 0.3;
    const y = height - 0.42;
    addPart(kitchen, createBlock(0.74, 0.56, 0.06), iron, [x, y, 0.46]);
    const light = createPanel(0.6, 0.42);
    addDecal(kitchen, light, flat(palette.windowLight), [x, y, 0.5]);
    const bar = createBlock(0.04, 0.42, 0.01);
    addDecal(kitchen, bar, flat(palette.ink), [x, y, 0.51]);
  }
  const tin = cel("#5a6a70");
  const x = width * 0.08;
  const pipe = createCylinder(0.12, 0.12, 0.7, 8);
  addPart(kitchen, pipe, tin, [x, height + 0.35, -0.1]);
  addPart(kitchen, createCone(0.24, 0.2, 8), tin, [x, height + 0.78, -0.1]);
}

function addLongTable(put: Putter, position: Position): void {
  const table = put(position);
  const wood = cel("#6b4a2c");
  addPart(table, createBlock(3.2, 0.08, 0.7), wood, [0, 0.62, 0]);
  for (const x of [-1.2, 1.2]) {
    addPart(table, createBlock(0.1, 0.6, 0.6), wood, [x, 0.3, 0]);
  }
  for (const z of [-0.75, 0.75]) {
    addPart(table, createBlock(3, 0.07, 0.3), wood, [0, 0.32, z]);
    for (const x of [-1.1, 1.1]) {
      addPart(table, createBlock(0.08, 0.3, 0.24), wood, [x, 0.15, z]);
    }
  }
  for (const [x, z, color] of [
    [-1.1, 0.1, "#a89f86"],
    [-0.3, -0.12, "#5a6a70"],
    [0.4, 0.14, "#a89f86"],
    [1.15, -0.05, "#5a6a70"],
  ] as const) {
    const bowl = createCylinder(0.17, 0.1, 0.12, 9);
    addPart(table, bowl, cel(color), [x, 0.72, z]);
    const soup = createDisc(0.14, 8);
    layDown(addDecal(table, soup, flat("#b8641e"), [x, 0.785, z]));
  }
  addCandle(table, [0.05, 0.66, 0.05]);
}

function addCandle(table: Object3D, position: Position): void {
  const candle = addGroup(table, position);
  const wax = createCylinder(0.05, 0.06, 0.2, 6);
  addPart(candle, wax, cel("#a89f86"), [0, 0.1, 0]);
  const flame = createBall(0.06, 6, 5);
  addDecal(candle, flame, flat(palette.lampLight), [0, 0.27, 0]);
}

/** Half a barrel full of embers. */
function addGrill(put: Putter, position: Position): void {
  const grill = put(position);
  const iron = cel(palette.iron);
  const barrel = createCylinder(0.45, 0.45, 1.7, 12);
  addPart(grill, barrel, iron, [0, 0.6, 0]).rotation.z = Math.PI / 2;
  addPart(grill, createBlock(1.6, 0.05, 0.74), flat("#d9641a"), [0, 0.96, 0]);
  for (let bar = 0; bar < 9; bar++) {
    const rod = createBlock(0.04, 0.04, 0.84);
    addPart(grill, rod, iron, [-0.72 + bar * 0.18, 1.02, 0]);
  }
  for (const [x, z] of [
    [-0.5, 0.1],
    [-0.15, -0.12],
    [0.22, 0.12],
    [0.56, -0.08],
  ] as const) {
    const sausage = createCylinder(0.07, 0.07, 0.36, 6);
    const part = addPart(grill, sausage, cel("#7a3020"), [x, 1.1, z]);
    part.rotation.set(Math.PI / 2, 0, 0.5);
  }
  for (const x of [-0.6, 0.6]) {
    addPart(grill, createBlock(0.08, 0.3, 0.6), iron, [x, 0.14, 0]);
  }
}
