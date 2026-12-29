import type { Object3D } from "three";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, layDown } from "../ink/parts.ts";
import { createBox, createPanel } from "../shapes/geometries.ts";
import { addCrate } from "../district/props.ts";
import { createTone, giveTone } from "../minigame/emphasis.ts";
import { addHangingLamp, addStandingBarrel } from "../minigame/hall-props.ts";
import { floorY, usualHalfWidth, wallZ } from "./measures.ts";

const hallTone = createTone("surroundings", "#33505f");

/** The warehouse around the belt. Nothing in here moves. */
export function buildHall(hall: Object3D, halfWidth: number): void {
  giveTone(hall, hallTone);
  // A wider belt pushes everything next to it aside.
  const aside = halfWidth - usualHalfWidth;
  const wall = createPanel(60, 24);
  addPart(hall, wall, cel("#2c5a6c"), [0, 9, wallZ]);
  const floor = createPanel(60, 40);
  layDown(addPart(hall, floor, cel("#27485a"), [0, floorY, 8]));
  for (const height of [3.05, 7]) {
    const beam = createBox(60, 0.3, 0.4, 0.03);
    addPart(hall, beam, cel("#1f4152"), [0, height, wallZ + 0.3]);
  }
  for (let column = 0; column < 11; column++) {
    addWindow(hall, (column - 5) * 2.9, 4.9, column);
  }
  addHangingLamp(hall, [-6.6 - aside, 6.2, -5.4], floorY);
  addHangingLamp(hall, [6.8 + aside, 6.2, -4.8], floorY);
  addStores(hall, aside);
}

/** Behind it, the sun goes down, as everywhere in the district. */
function addWindow(hall: Object3D, x: number, y: number, column: number): void {
  const frame = createPanel(2, 1.9);
  addDecal(hall, frame, flat(palette.ink), [x, y, wallZ + 0.02]);
  for (const [side, row] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ] as const) {
    const isBright = (column * 3 + side * 2 + row * 5) % 4 === 0;
    const pane = createPanel(0.84, 0.78);
    addDecal(hall, pane, flat(isBright ? "#f7c62c" : palette.sunset), [
      x + side * 0.48,
      y + row * 0.44,
      wallZ + 0.04,
    ]);
  }
}

/** What is still waiting for its turn on the belt, far away from whoever is on it. */
function addStores(hall: Object3D, aside: number): void {
  for (const [x, height, z, size, turn] of [
    [-6.1, 0, -6.6, 1.25, 0.2],
    [-7.6, 0, -7.1, 1.25, -0.1],
    [-6.9, 1.25, -6.9, 1.05, 0.5],
    [6.5, 0, -7.4, 1.25, -0.25],
  ] as const) {
    const place = [x + Math.sign(x) * aside, floorY + height, z] as const;
    addCrate(hall, place, size, turn);
  }
  for (const [x, z] of [
    [6.2, -2.6],
    [7.2, -3.1],
    [6.9, -1.9],
  ] as const) {
    addStandingBarrel(hall, [x + Math.sign(x) * aside, floorY, z]);
  }
}
