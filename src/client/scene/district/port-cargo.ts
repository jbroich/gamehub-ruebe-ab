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
  createCylinder,
  createPanel,
  createSlab,
} from "../shapes/geometries.ts";
import { cardboard, sackcloth } from "./market-goods.ts";
import {
  addDisplay,
  addHandCart,
  addHangings,
  addPalletLoad,
  type Putter,
} from "./stock.ts";

/** What came in tonight, and what nobody declared. */
export function fillPort(put: Putter): void {
  addContainerStack(
    put,
    [15.1, 0, -4.45],
    [
      ["#5a3a2c", "#4a3026"],
      ["#3d5a4a", "#33493e"],
    ],
  );
  addContainerStack(
    put,
    [18.9, 0, -4.45],
    [
      ["#2f5564", "#274652"],
      ["#6d4a2a", "#5a3d24"],
      ["#4a5548", "#3c463b"],
    ],
  );
  addPalletLoad(put, [14.6, 3, -4.3], 0.1, 2, cardboard);
  addNets(put, [23.8, 0, 1.7]);
  addNets(put, [13.9, 0, -0.2]);
  addFishCrates(put, [15.4, 0, 1.15]);
  addPalletLoad(put, [12, 0, -0.6], 0.1, 3, sackcloth);
  addPalletLoad(put, [25.1, 0, 0.1], -0.1, 2, cardboard, "FISH");
  addHandCart(put, [17.2, 0, 2.3], 0.12, "FISH");
  addBoat(put, [29, 0, 3.4]);
  addPalletLoad(put, [28.9, 0, 6.2], 0.15, 3, cardboard);
}

function addContainerStack(
  put: Putter,
  [x, y, z]: Position,
  colors: readonly (readonly [string, string])[],
): void {
  colors.forEach(([wall, rib], level) => {
    const shift = (level % 2) * 0.12;
    const container = put([x + shift, y + level * 1.5, z]);
    addPart(container, createBlock(3.6, 1.44, 2), cel(wall), [0, 0.74, 0]);
    for (let bar = 0; bar < 9; bar++) {
      const beam = createBlock(0.14, 1.2, 0.08);
      addPart(container, beam, cel(rib), [-1.6 + bar * 0.4, 0.74, 1]);
    }
    for (const height of [0.08, 1.42]) {
      const beam = createBlock(3.66, 0.14, 2.1);
      addPart(container, beam, cel(rib), [0, height, 0]);
    }
  });
}

/** A frame where nets dry, with corks and whatever got caught in them. */
function addNets(put: Putter, position: Position): void {
  const rack = put(position, 0.1);
  const wood = cel(palette.oldWood);
  for (const x of [-1.05, 1.05]) {
    addPart(rack, createBlock(0.1, 1.95, 0.1), wood, [x, 0.98, 0]);
  }
  addPart(rack, createBlock(2.4, 0.1, 0.1), wood, [0, 1.9, 0]);
  const net = createSlab(
    [
      [-0.98, 0],
      [0.98, 0],
      [0.9, -1.1],
      [0.5, -1.45],
      [0, -1.2],
      [-0.55, -1.5],
      [-0.95, -1.05],
    ],
    0.03,
  );
  addPart(rack, net, cel("#2c4a48"), [0, 1.86, 0]);
  for (let line = 0; line < 7; line++) {
    for (const lean of [-0.6, 0.6]) {
      const strand = createPanel(0.035, 1.1);
      const place: Position = [-0.66 + line * 0.22, 1.3, 0.045];
      addDecal(rack, strand, cel("#4f8272"), place).rotation.z = lean;
    }
  }
  for (let cork = 0; cork < 6; cork++) {
    const float = createBall(0.09, 7, 5);
    const color = cork % 2 ? "#a5582a" : "#a0957c";
    addPart(rack, float, cel(color), [-0.85 + cork * 0.34, 1.78, 0.08]);
  }
  addHangings(rack, [0.1, 1.5, 0.1], 0.7, ["FISH"]);
}

function addFishCrates(put: Putter, position: Position): void {
  const pile = put(position, -0.1);
  for (const [x, y] of [
    [-0.55, 0],
    [0.5, 0],
    [-0.45, 0.3],
    [0.52, 0.3],
    [0.05, 0.6],
  ] as const) {
    addDisplay(pile, [x, y, 0], "FISH", 0.95, 0);
  }
}

/** Taken out of the water, because it knew too much. */
function addBoat(put: Putter, position: Position): void {
  const place = put(position, 0.5);
  const wood = cel(palette.oldWood);
  for (const x of [-0.9, 0.9]) {
    addPart(place, createBlock(0.14, 0.55, 1), wood, [x, 0.27, 0]);
  }
  const boat = addGroup(place, [0, 0.5, -0.55]);
  const hull = createSlab(
    [
      [-1.7, 0.75],
      [-1.35, 0],
      [1.2, 0],
      [1.95, 0.95],
    ],
    1.1,
  );
  const white = cel("#8f8a76");
  addPart(boat, hull, cel("#35596b"));
  addPart(boat, createBlock(3.5, 0.1, 1.2), white, [0.05, 0.78, 0.55]);
  addPart(boat, createBlock(0.9, 0.7, 0.8), white, [-0.6, 1.1, 0.55]);
  const window = createPanel(0.5, 0.26);
  addDecal(boat, window, flat(palette.windowLight), [-0.6, 1.2, 0.96]);
  addPart(boat, createCylinder(0.04, 0.05, 1.8, 6), wood, [0.4, 1.6, 0.55]);
  const puddle = createPanel(2.6, 0.9);
  layDown(addDecal(place, puddle, cel("#3d525c"), [0, 0.01, 0.2]));
}
