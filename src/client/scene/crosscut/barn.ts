import type { Object3D } from "three";
import { addCrate } from "../district/props.ts";
import { cel, type Drawing, flat } from "../ink/paint.ts";
import {
  addDecal,
  addPart,
  addThing,
  layDown,
  type Position,
} from "../ink/parts.ts";
import { addHangingLamp } from "../minigame/hall-props.ts";
import {
  createBox,
  createCylinder,
  createPanel,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { wallZ } from "./measures.ts";
import { addPumpkin } from "./pumpkin.ts";

/** The pumpkin store behind the market. Nobody hears anything here. */
export function buildBarn(barn: Object3D): void {
  const wall = createPanel(44, 13);
  const planks = cel("#ffffff", { drawing: createPlanks() });
  addPart(barn, wall, planks, [0, 6.4, wallZ]);
  const floor = createPanel(44, 26);
  layDown(addPart(barn, floor, cel("#53505f"), [0, 0, 8]));
  const joint = flat("#413e4f");
  for (let line = 0; line < 9; line++) {
    const along = createPanel(40, 0.04);
    layDown(addDecal(barn, along, joint, [0, 0.004, line * 1.05 - 2.6]));
  }
  for (let line = -12; line <= 12; line++) {
    const across = createPanel(0.04, 1.05);
    const z = ((line + 40) % 8) * 1.05 - 2.08;
    layDown(addDecal(barn, across, joint, [line * 0.93, 0.004, z]));
  }
  for (const x of [-7.4, -2.5, 2.5, 7.4]) {
    const beam = createBox(0.34, 13, 0.3, 0.03);
    addPart(barn, beam, cel("#3b2433"), [x, 6.4, wallZ + 0.16]);
  }
  const beam = createBox(44, 0.36, 0.34, 0.03);
  addPart(barn, beam, cel("#3b2433"), [0, 4.6, wallZ + 0.2]);
  addStraw(barn);
  addStock(barn);
  for (const side of [-1, 1]) {
    addHangingLamp(barn, [side * 5.7, 4.3, -1.5], 0).castShadow = false;
  }
  addHangingLamp(barn, [0, 4.5, -1.9], 0).castShadow = false;
}

function createPlanks(): Drawing {
  const [width, height] = [2048, 604];
  return {
    width,
    height,
    draw(context) {
      const random = createRandom(9);
      const count = 58;
      const plank = width / count;
      for (let index = 0; index < count; index++) {
        context.fillStyle = random.pick(["#5c3c50", "#654458", "#533548"]);
        context.fillRect(index * plank, 0, plank, height);
        context.fillStyle = "#38212f";
        context.fillRect(index * plank, 0, 3, height);
        for (let knot = 0; knot < 2; knot++) {
          const [x, y] = [
            random.between(8, plank - 8),
            random.between(0, height),
          ];
          context.fillRect(index * plank + x, y, 5, random.between(8, 30));
        }
      }
    },
  };
}

/** Bales on both sides, where nobody stands. */
function addStraw(barn: Object3D): void {
  const bales: readonly (readonly [...Position, turn: number])[] = [
    [-6.5, 0.36, -1.5, 0.12],
    [-6.35, 1.08, -1.6, -0.1],
    [-7.5, 0.36, -0.7, 0.5],
    [6.6, 0.36, -1.5, -0.14],
    [7.6, 0.36, -0.8, -0.4],
  ];
  for (const [x, y, z, turn] of bales) {
    const bale = addThing(barn, [x, y, z], turn);
    const straw = createBox(1.3, 0.72, 0.8, 0.09);
    addPart(bale, straw, cel("#d9ae45"));
    for (const side of [-0.34, 0.34]) {
      const string = createBox(0.05, 0.75, 0.83, 0.01);
      addPart(bale, string, cel("#8c4a2a"), [side, 0, 0]);
    }
  }
}

function addStock(barn: Object3D): void {
  const stock: readonly (readonly [
    ...Position,
    size: number,
    color: string,
  ])[] = [
    [-0.72, 0, -1.9, 0.56, "#d8702a"],
    [0.42, 0, -2.1, 0.68, "#b9551f"],
    [-0.2, 0, -1.25, 0.38, "#e58f3a"],
    [-0.15, 0.62, -2.05, 0.4, "#c9602a"],
    [0.95, 0, -1.4, 0.3, "#7f9347"],
    [-5.35, 0, -2.1, 0.5, "#c9602a"],
    [5.5, 0, -2.2, 0.6, "#d8702a"],
    [5.0, 0, -1.7, 0.34, "#7f9347"],
    [6.5, 0.72, -1.5, 0.42, "#e58f3a"],
  ];
  for (const [x, y, z, size, color] of stock) {
    addPumpkin(barn, [x, y, z], size, color);
  }
  addCrate(barn, [-5.0, 0, -1.7], 0.6, 0.3);
  const bucket = createCylinder(0.24, 0.18, 0.4, 16);
  addPart(barn, bucket, cel("#7d97a0"), [0.1, 0.2, 0.9]);
}
