import type { Object3D } from "three";
import {
  countPresses,
  findHalfWidth,
  findPressX,
  juicePress,
} from "../../../shared/minigames/juice-press.ts";
import { addCrate, createHazardStripes } from "../district/props.ts";
import { cel, type Drawing, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, addThing, layDown } from "../ink/parts.ts";
import { addHangingLamp, addStandingBarrel } from "../minigame/hall-props.ts";
import {
  createBox,
  createCylinder,
  createPanel,
  createRing,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { wallZ } from "./measures.ts";

const { halfDepth } = juicePress;

/** The juicing hall. Everything in it can be hosed down. */
export function buildPressHall(hall: Object3D, figureCount: number): void {
  const presses = countPresses(figureCount);
  const halfWidth = findHalfWidth(figureCount) * presses;
  const wall = createPanel(50, 14);
  addPart(hall, wall, cel("#8a5a3a"), [0, 7, wallZ]);
  const tiles = createPanel(50, 3.4);
  const paint = cel("#ffffff", { drawing: createTiles() });
  addDecal(hall, tiles, paint, [0, 1.7, wallZ + 0.012]);
  const ledge = createBox(50, 0.14, 0.16, 0.02);
  addPart(hall, ledge, cel("#5c3826"), [0, 3.44, wallZ + 0.08]);
  const floor = createPanel(50, 30);
  layDown(addPart(hall, floor, cel("#7d6a55"), [0, -0.1, 8]));
  const joint = flat("#665443");
  for (let line = -14; line <= 14; line++) {
    const across = createPanel(0.04, 22);
    layDown(addDecal(hall, across, joint, [line * 1.3, -0.094, 6]));
  }
  addBasin(hall, halfWidth);
  for (let press = 0; press < presses; press++) {
    addFrame(hall, findPressX(press, figureCount), halfWidth / presses);
  }
  addPipes(hall);
  for (const side of [-1, 1]) {
    addHangingLamp(hall, [side * (halfWidth + 1.7), 5, -1.9], 0);
    addCrate(hall, [side * (halfWidth + 2.6), -0.1, -3.2], 1, side * 0.2);
    addCrate(hall, [side * (halfWidth + 2.7), 0.9, -3.3], 0.7, side * -0.3);
    addStandingBarrel(hall, [side * (halfWidth + 1.4), -0.1, -3.6]);
  }
}

function createTiles(): Drawing {
  const [width, height] = [2048, 139];
  return {
    width,
    height,
    draw(context) {
      const random = createRandom(21);
      const size = height / 6;
      context.fillStyle = "#e7d9b8";
      context.fillRect(0, 0, width, height);
      for (let tile = 0; tile < 110; tile++) {
        const column = Math.floor(random.between(0, width / size));
        const row = Math.floor(random.between(0, 6));
        context.fillStyle = random.pick(["#d9c79e", "#efe4c8", "#cdb98e"]);
        context.fillRect(column * size, row * size, size, size);
      }
      context.fillStyle = "#c9652c";
      context.fillRect(0, size, width, size);
      context.strokeStyle = "#a8946c";
      context.lineWidth = 2;
      context.beginPath();
      for (let x = 0; x < width; x += size) {
        context.moveTo(x, 0);
        context.lineTo(x, height);
      }
      for (let y = 0; y < height; y += size) {
        context.moveTo(0, y);
        context.lineTo(width, y);
      }
      context.stroke();
    },
  };
}

/** Where the juice runs together. Dark, so that the light of a hole counts. */
function addBasin(hall: Object3D, halfWidth: number): void {
  const basin = addThing(hall);
  const [width, depth] = [2 * halfWidth, 2 * halfDepth];
  const steel = createBox(width + 0.5, 0.1, depth + 0.5, 0.02);
  addPart(basin, steel, cel("#39434d"), [0, -0.052, 0]);
  const groove = flat("#2b333c");
  for (let line = -3; line <= 3; line++) {
    const panel = createPanel(width, 0.05);
    layDown(addDecal(basin, panel, groove, [0, 0.004, line * 0.72]));
  }
  for (const side of [-1, 1]) {
    const drawing = createHazardStripes(width + 0.5, 0.16, 38);
    const rim = createPanel(width + 0.5, 0.16);
    const paint = cel("#ffffff", { drawing });
    const z = side * (halfDepth + 0.17);
    layDown(addDecal(basin, rim, paint, [0, 0.006, z]));
  }
}

/** Two posts behind, and a beam that everything hangs from. */
function addFrame(hall: Object3D, x: number, halfWidth: number): void {
  const frame = addThing(hall, [x, 0, -halfDepth - 0.55]);
  const paint = cel(palette.rust);
  for (const side of [-1, 1]) {
    const post = createBox(0.36, 7.4, 0.4, 0.03);
    addPart(frame, post, paint, [side * (halfWidth - 0.25), 3.6, 0]);
  }
  const beam = createBox(2 * halfWidth, 0.5, 0.6, 0.04);
  addPart(frame, beam, paint, [0, 6.2, 0]);
  const arm = createBox(0.7, 0.5, halfDepth + 0.9, 0.04);
  addPart(frame, arm, paint, [0, 6.2, halfDepth / 2 + 0.3]).castShadow = false;
}

function addPipes(hall: Object3D): void {
  const copper = cel("#b8743a");
  for (const y of [4.3, 4.75]) {
    const pipe = createCylinder(0.09, 0.09, 40, 12);
    const part = addPart(hall, pipe, copper, [0, y, wallZ + 0.25]);
    part.rotation.z = Math.PI / 2;
  }
  for (const x of [-6, -1.2, 5.2]) {
    const valve = createRing(0.2, 0.04, 8, 20);
    addPart(hall, valve, cel("#c23a22"), [x, 4.3, wallZ + 0.42]);
  }
}
