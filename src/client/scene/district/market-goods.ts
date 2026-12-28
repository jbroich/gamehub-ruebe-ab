import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, type Position } from "../ink/parts.ts";
import {
  createBlock,
  createCylinder,
  createDisc,
} from "../shapes/geometries.ts";
import {
  addAwning,
  addBooth,
  addHandCart,
  addHangings,
  addPalletLoad,
  type Putter,
} from "./stock.ts";

export const cardboard = ["#8a6238", "#75522f"] as const;
export const sackcloth = ["#8d7446", "#7a643c"] as const;

/** Everything that is sold here at night, and nobody asks where it is from. */
export function fillMarket(put: Putter): void {
  const wall = put([0, 0, -5.2]);
  addAwning(wall, [-8.3, 3.72, 0], ["#7c3428", "#a0957c"], 2.7, 1);
  addAwning(wall, [-1.7, 3.72, 0], ["#7c3428", "#a0957c"], 2.7, 1);
  addAwning(wall, [-5, 3.72, 0], ["#2d5a63", "#8f8a76"], 2.7, 1);
  addAwning(wall, [3.9, 2.86, 0], ["#4b6a34", "#a0957c"], 2.7, 0.9);
  addAwning(wall, [7.4, 2.86, 0], ["#5c3f70", "#a0957c"], 2.7, 0.9);
  addHangings(wall, [-9.5, 3.42, 0.9], 2.4, ["LANTERN", "SAUSAGE", "LANTERN"]);
  addHangings(wall, [-2.9, 3.42, 0.9], 2.4, ["LANTERN", "GARLIC", "LANTERN"]);

  addPalletLoad(put, [-4.25, 0.9, -4.65], 0.06, 3, cardboard, "CABBAGE");
  addPalletLoad(put, [-7.7, 0.9, -4.7], -0.05, 2, sackcloth, "ONION");
  addPalletLoad(put, [-3.9, 0, -0.65], 0.1, 2, cardboard, "TOMATO");
  addPalletLoad(put, [-7.2, 0, -0.75], -0.12, 2, sackcloth);
  addHandCart(put, [-1.6, 0, -0.5], 0.15, "SACKS");
  addHandCart(put, [2.6, 0, 2.55], -0.1, "MELON");
  addBooth(put, [-6.85, 0, 2.45], 0.06, {
    width: 1.8,
    colors: ["#4b6a34", "#a0957c"],
    displays: ["CABBAGE", "CARROT", "TOMATO"],
    hangings: ["GARLIC", "SAUSAGE", "PAN", "GARLIC"],
  });
  addBooth(put, [6.4, 0, 2.75], -0.04, {
    width: 1.8,
    colors: ["#8a4a22", "#a0957c"],
    displays: ["POTATO", "ONION", "MELON"],
    hangings: ["SAUSAGE", "LANTERN", "SAUSAGE"],
  });
  addScales(put, [-3.95, 0, 1.75]);
  addPalletLoad(put, [10.5, 0, -4.3], 0.1, 4, cardboard);
  addPalletLoad(put, [9.1, 0, -4.6], -0.1, 3, sackcloth, "POTATO");
}

/** They show whatever the seller wants. */
function addScales(put: Putter, position: Position): void {
  const scales = put(position, 0.15);
  const iron = cel("#4a5a5e");
  addPart(scales, createBlock(1, 0.16, 0.8), iron, [0, 0.08, 0.1]);
  addPart(scales, createBlock(0.22, 1.3, 0.18), iron, [0, 0.7, -0.25]);
  const dial = createCylinder(0.42, 0.42, 0.16, 16);
  addPart(scales, dial, cel(palette.iron), [0, 1.6, -0.2]).rotation.x =
    Math.PI / 2;
  addDecal(scales, createDisc(0.34, 16), cel("#c9c0a6"), [0, 1.6, -0.11]);
  const needle = createBlock(0.04, 0.3, 0.01);
  const place: Position = [0.1, 1.68, -0.1];
  addDecal(scales, needle, flat(palette.red), place).rotation.z = -0.9;
  const sack = createCylinder(0.2, 0.3, 0.5, 9);
  addPart(scales, sack, cel("#94794a"), [0, 0.4, 0.15]);
}
