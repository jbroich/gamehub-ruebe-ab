import { Vector3 } from "three";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addPart,
  addRodDecal,
  layDown,
  type Position,
} from "../ink/parts.ts";
import {
  createBlock,
  createBox,
  createCylinder,
  createDisc,
  createPanel,
} from "../shapes/geometries.ts";
import {
  addHandCart,
  addHangings,
  addPalletLoad,
  type Putter,
} from "./stock.ts";

const frozenBoxes = ["#5f7f8c", "#4f6d7a"] as const;

/** Whatever has to stay cold until nobody looks for it any longer. */
export function fillColdStore(put: Putter): void {
  addLorry(put, [-14.4, 0, -2.25]);
  addMeatRail(put, [-20.6, 0, -2.1]);
  addIceWall(put, [-25.6, 0, -2.7], 4);
  addPalletLoad(put, [-26.8, 0, -0.4], 0.12, 4, frozenBoxes);
  addPalletLoad(put, [-27.3, 0, 2.6], -0.1, 3, frozenBoxes, "FISH");
  addPalletLoad(put, [-26.3, 0, 3.9], 0.1, 2, frozenBoxes);
  addHandCart(put, [-24, 0, -1.2], -0.15, "ICE");
  addPalletLoad(put, [-11.4, 0, -0.6], 0.1, 3, frozenBoxes);
}

/** It keeps its engine running, somebody may have to leave in a hurry. */
function addLorry(put: Putter, position: Position): void {
  const lorry = put(position, 0.06);
  const blue = cel("#2f6478");
  const iron = cel(palette.iron);
  const cargo = createBox(3.7, 1.9, 1.75, 0.05);
  addPart(lorry, cargo, cel("#a9bcc0"), [0.5, 1.55, 0]);
  addPart(lorry, createBlock(3.76, 0.3, 1.8), blue, [0.5, 1.05, 0]);
  addPart(lorry, createBox(1.15, 1.35, 1.6, 0.12), blue, [-2, 1.05, 0]);
  addPart(lorry, createBlock(0.9, 0.5, 1.2), cel("#7d9096"), [-1.6, 2.1, 0]);
  addPart(lorry, createBlock(5, 0.2, 1.2), cel(palette.rubber), [0, 0.42, 0]);
  addDecal(lorry, createPanel(0.7, 0.46), flat(palette.navy), [-2, 1.35, 0.81]);
  addPart(lorry, createBlock(0.12, 0.2, 1.6), iron, [-2.6, 0.45, 0]);
  const headlight = createDisc(0.1, 8);
  addDecal(lorry, headlight, flat(palette.lampLight), [-2.35, 0.72, 0.81]);
  const middle = new Vector3(0.7, 1.85, 0.885);
  for (let arm = 0; arm < 3; arm++) {
    const angle = arm * 1.047 + 0.52;
    const reach = new Vector3(Math.cos(angle), Math.sin(angle), 0);
    addRodDecal(
      lorry,
      middle.clone().addScaledVector(reach, -0.42),
      middle.clone().addScaledVector(reach, 0.42),
      0.04,
      flat("#2f6478"),
    );
  }
  for (const x of [-1.9, 1, 1.75]) {
    for (const z of [-0.75, 0.75]) {
      const tire = createCylinder(0.36, 0.36, 0.24, 14);
      const wheel = addPart(lorry, tire, cel(palette.rubber), [x, 0.36, z]);
      wheel.rotation.x = Math.PI / 2;
    }
    addDecal(lorry, createDisc(0.17, 10), cel(palette.slate), [x, 0.36, 0.875]);
  }
}

function addMeatRail(put: Putter, position: Position): void {
  const rail = put(position);
  const iron = cel("#4d7686");
  for (const x of [-1.7, 1.7]) {
    addPart(rail, createBlock(0.12, 2.5, 0.12), iron, [x, 1.25, 0]);
    addPart(rail, createBlock(0.14, 0.12, 1.1), iron, [x, 0.06, 0]);
  }
  addPart(rail, createBlock(3.7, 0.12, 0.12), iron, [0, 2.46, 0]);
  addHangings(rail, [-1.6, 2.4, 0], 3.2, ["HAM", "FISH", "HAM", "HAM", "FISH"]);
  const drips = createPanel(3, 0.7);
  layDown(addDecal(rail, drips, cel("#6f8f9a"), [0, 0.012, 0.1]));
}

/** Cut from the canal in the winter, sold by the piece in the summer. */
function addIceWall(put: Putter, position: Position, width: number): void {
  const wall = put(position, 0.08);
  for (let row = 0; row < 4; row++) {
    for (let block = 0; block < width - row; block++) {
      const x = (block - (width - row - 1) / 2) * 0.96;
      const isBright = (block + row) % 2 === 0;
      const y = row * 0.64 + 0.31;
      const paint = cel(isBright ? "#9ccbd6" : "#86b7c4");
      addPart(wall, createBlock(0.92, 0.6, 0.8), paint, [x, y, 0]);
      if (!isBright) continue;
      const glint = createPanel(0.34, 0.05);
      addDecal(wall, glint, flat("#dff4f6"), [x - 0.15, y + 0.16, 0.41]);
    }
  }
}
