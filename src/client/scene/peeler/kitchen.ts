import { type Object3D, Vector3 } from "three";
import { addCrate } from "../district/props.ts";
import { cel, type Drawing, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addPart,
  addRod,
  addThing,
  layDown,
  type Position,
} from "../ink/parts.ts";
import { addHangingLamp } from "../minigame/hall-props.ts";
import {
  createBall,
  createBox,
  createCylinder,
  createPanel,
  createRing,
  createTube,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { findHalfWidth, wallZ } from "./measures.ts";

/** The peeling room behind the canteen. Vegetables lower their voices here. */
export function buildKitchen(kitchen: Object3D, figureCount: number): void {
  const reach = findHalfWidth(figureCount) + 1.4;
  const wall = createPanel(44, 13);
  addPart(kitchen, wall, cel("#2f5a4c"), [0, 5.5, wallZ]);
  const tiles = createPanel(44, 2.6);
  const paint = cel("#ffffff", { drawing: createTiles() });
  addDecal(kitchen, tiles, paint, [0, 1.3, wallZ + 0.012]);
  const ledge = createBox(44, 0.12, 0.14, 0.02);
  addPart(kitchen, ledge, cel("#214537"), [0, 2.65, wallZ + 0.07]);
  const floor = createPanel(44, 26);
  layDown(addPart(kitchen, floor, cel("#4c6a5e"), [0, 0, 8]));
  const joint = flat("#3a5449");
  for (let line = -9; line <= 9; line++) {
    const across = createPanel(0.035, 14);
    layDown(addDecal(kitchen, across, joint, [line * 1.1, 0.004, 4]));
  }
  for (let line = 0; line < 7; line++) {
    const along = createPanel(30, 0.035);
    layDown(addDecal(kitchen, along, joint, [0, 0.004, line * 1.1 - 1.8]));
  }
  addHooks(kitchen, reach);
  addPeelings(kitchen, reach);
  for (const side of [-1, 1]) {
    addPot(kitchen, [side * (reach + 0.35), 0, -1.3], side);
    addCrate(kitchen, [side * (reach + 1.5), 0, -1.1], 0.95, side * 0.2);
    addHangingLamp(kitchen, [side * (reach + 0.5), 3.9, -0.9], 0);
  }
}

function createTiles(): Drawing {
  const [width, height] = [2048, 160];
  return {
    width,
    height,
    draw(context) {
      const random = createRandom(13);
      const size = height / 8;
      context.fillStyle = "#c3d3bd";
      context.fillRect(0, 0, width, height);
      for (let tile = 0; tile < 130; tile++) {
        const column = Math.floor(random.between(0, width / size));
        const row = Math.floor(random.between(0, 8));
        context.fillStyle = tile % 3 ? "#a9bfa6" : "#8fae98";
        context.fillRect(column * size, row * size, size, size);
      }
      context.fillStyle = "#3d7a5f";
      context.fillRect(0, size, width, size);
      context.strokeStyle = "#7d9a86";
      context.lineWidth = 2;
      context.beginPath();
      for (let column = 0; column < width / size; column++) {
        context.moveTo(column * size, 0);
        context.lineTo(column * size, height);
      }
      for (let row = 0; row < 8; row++) {
        context.moveTo(0, row * size);
        context.lineTo(width, row * size);
      }
      context.stroke();
    },
  };
}

/** Tools on a rail, each of them larger than it needs to be. */
function addHooks(kitchen: Object3D, reach: number): void {
  const steel = cel(palette.steel);
  const rail = addThing(kitchen);
  const from = new Vector3(-reach - 1, 2.35, wallZ + 0.22);
  addRod(rail, from, new Vector3(reach + 1, 2.35, wallZ + 0.22), 0.035, steel);
  const count = Math.floor(2 * reach);
  for (let index = 0; index < count; index++) {
    const x = (index - (count - 1) / 2) * 1.02;
    const tool = addThing(kitchen, [x, 2.32, wallZ + 0.26]);
    const wood = cel(index % 2 ? "#7a4c26" : palette.rust);
    addPart(tool, createRing(0.05, 0.014, 6, 12), steel);
    const handle = createBox(0.09, 0.36, 0.06, 0.02);
    addPart(tool, handle, wood, [0, -0.23, 0]);
    if (index % 3 === 0) {
      const head = createCylinder(0.24, 0.24, 0.04, 22);
      const part = addPart(tool, head, steel, [0, -0.64, 0]);
      part.rotation.x = Math.PI / 2;
    } else if (index % 3 === 1) {
      const head = createBox(0.34, 0.5, 0.03, 0.01);
      addPart(tool, head, cel("#c8d2d0"), [0.08, -0.66, 0]);
    } else {
      for (const side of [-1, 0, 1]) {
        const tine = createCylinder(0.02, 0.012, 0.42, 8);
        addPart(tool, tine, steel, [side * 0.08, -0.62, 0]);
      }
      addPart(tool, createBox(0.22, 0.05, 0.05, 0.01), steel, [0, -0.42, 0]);
    }
  }
}

function addPot(kitchen: Object3D, place: Position, side: number): void {
  const pot = addThing(kitchen, place);
  const steel = cel("#7d9096");
  addPart(pot, createCylinder(0.6, 0.56, 0.86, 30), steel, [0, 0.43, 0]);
  const rim = createRing(0.6, 0.045, 8, 30);
  const edge = addPart(pot, rim, cel("#a9bcc0"), [0, 0.86, 0]);
  edge.rotation.x = Math.PI / 2;
  const water = createCylinder(0.56, 0.56, 0.03, 30);
  addPart(pot, water, cel("#c9a25a"), [0, 0.78, 0]);
  for (let piece = 0; piece < 5; piece++) {
    const angle = piece * 1.3 + side;
    const potato = createBall(0.16, 10, 7);
    addPart(pot, potato, cel("#e6cf8e"), [
      Math.sin(angle) * 0.3,
      0.82,
      Math.cos(angle) * 0.3,
    ]).scale.y = 0.7;
  }
}

/** What is left of everybody who was here before. */
function addPeelings(kitchen: Object3D, reach: number): void {
  const random = createRandom(27);
  const colors = ["#cf8a2e", "#d92a1a", "#74408f", "#8fb04a", "#e2b06c"];
  for (let index = 0; index < 18; index++) {
    const x = random.between(-reach - 1.2, reach + 1.2);
    const z = random.between(1.6, 3);
    const [radius, turns] = [
      random.between(0.1, 0.2),
      random.between(0.45, 0.8),
    ];
    const points = Array.from({ length: 9 }, (_, step) => {
      const angle = (step / 8) * turns * Math.PI * 2;
      const reach = radius * (1 + step * 0.05);
      return new Vector3(
        Math.cos(angle) * reach,
        0.03 + 0.05 * Math.abs(Math.sin(angle * 1.5)),
        Math.sin(angle) * reach,
      );
    });
    const strip = createTube(points, { radius: 0.03, segments: 16, sides: 5 });
    const part = addPart(kitchen, strip, cel(random.pick(colors)), [x, 0, z]);
    part.rotation.y = random.between(0, 6);
  }
}
