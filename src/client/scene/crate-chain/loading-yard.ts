import { Group, type Object3D, Vector3 } from "three";
import {
  type Chains,
  crateChain as rules,
} from "../../../shared/minigames/crate-chain.ts";
import { buildHall, containerColors } from "../district/market.ts";
import {
  addContainer,
  addCrate,
  addLamp,
  createHazardStripes,
} from "../district/props.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addPart,
  addRod,
  addThing,
  layDown,
  type Position,
} from "../ink/parts.ts";
import { addStandingBarrel } from "../minigame/hall-props.ts";
import { addStreet, addSunset } from "../minigame/yard-props.ts";
import { createBox, createPanel } from "../shapes/geometries.ts";

const ramp = { left: -9.6, right: 3.7, back: -5.2, front: -1.75 } as const;
const slideSlope = 0.62;
const slideLength = 2.6;

/** Where goods wait on a slide, the first one comes next. */
export function findWaiting(
  chains: Chains,
  team: 0 | 1,
  index: number,
): Position {
  const { x, y, z } = chains.findStart(team, -1);
  const back = 0.35 + index * 0.72;
  return [x - back, y + 0.24 + back * slideSlope, z];
}

/** The place where the market sends off what others have bought. */
export function buildLoadingYard(yard: Object3D, chains: Chains): void {
  addSunset(yard);
  addStreet(yard, {
    seed: 23,
    left: -8,
    right: 8,
    back: ramp.front + 0.1,
    front: 5.4,
  });
  const hall = new Group();
  // The hall was built for its own place, this moves its front to here.
  hall.position.set(1.6, 0, ramp.back + 5.28);
  yard.add(hall);
  buildHall(hall);
  addRamp(yard);
  for (const row of [0, 1] as const) addSlide(yard, chains, row);
  addPlaces(yard, chains);
  addLamp(yard, -9.4, 1.4);
  addContainer(yard, [-10.6, 0, 5], 3.4, containerColors.teal);
  addContainer(yard, [11.4, 0, -5], 3.6, containerColors.orange);
  const { y } = rules.rows[1];
  addCrate(yard, [-8.6, y, -4.5], 0.9, 0.2);
  addCrate(yard, [-4.9, y, -4.7], 0.8, -0.15);
  addCrate(yard, [1.2, y, -4.6], 0.85, 0.3);
  addStandingBarrel(yard, [2.6, y, -4.5]);
  addStandingBarrel(yard, [-8.3, 0, 3.5]);
  addStandingBarrel(yard, [-7.4, 0, 3.9]);
}

function addRamp(yard: Object3D): void {
  const { y } = rules.rows[1];
  const width = ramp.right - ramp.left;
  const depth = ramp.front - ramp.back;
  const middleX = (ramp.left + ramp.right) / 2;
  const block = addThing(yard, [middleX, 0, (ramp.front + ramp.back) / 2]);
  const shape = createBox(width, y, depth, 0.04);
  addPart(block, shape, cel("#8fa09a"), [0, y / 2, 0]);
  const stripes = flat("#ffffff", {
    drawing: createHazardStripes(width, 0.24, 32),
  });
  const edge = createPanel(width, 0.24);
  addDecal(block, edge, stripes, [0, y - 0.14, depth / 2 + 0.006]);
  for (let buffer = 0; buffer < 9; buffer++) {
    const x = (buffer - 4) * 1.45;
    const rubber = createBox(0.34, 0.42, 0.16, 0.04);
    addPart(block, rubber, cel(palette.rubber), [x, 0.27, depth / 2 + 0.05]);
  }
}

/** Steel, polished by years of cabbage. */
function addSlide(yard: Object3D, chains: Chains, row: 0 | 1): void {
  // Both teams have the same, whoever is in front.
  const { x, y, z } = chains.findStart(chains.findRow(row), -1);
  const ground = rules.rows[row].y;
  const slide = addThing(yard);
  const angle = Math.atan(slideSlope);
  const findPoint = (share: number, up: number, side: number) =>
    new Vector3(
      x - 0.1 - share * slideLength * Math.cos(angle),
      y + up + share * slideLength * Math.sin(angle),
      z + side,
    );
  const bed = createBox(slideLength, 0.09, 0.74, 0.02);
  const middle = findPoint(0.5, -0.12, 0).toArray();
  addPart(slide, bed, cel(palette.steel), middle).rotation.z = -angle;
  const color = cel(palette.oldWood);
  for (const side of [-1, 1]) {
    const cheek = createBox(slideLength + 0.1, 0.34, 0.07, 0.02);
    const place = findPoint(0.5, -0.02, side * 0.4).toArray();
    addPart(slide, cheek, color, place).rotation.z = -angle;
    for (const share of [0.2, 0.82]) {
      const top = findPoint(share, -0.15, side * 0.36);
      const foot = top.clone().setY(ground);
      addRod(slide, foot, top, 0.045, cel(palette.iron));
    }
  }
}

/** Painted on the ground, so that everybody finds their place. */
function addPlaces(yard: Object3D, chains: Chains): void {
  for (const row of [0, 1] as const) {
    const { y, z } = rules.rows[row];
    const paint = flat(row === 0 ? "#7fa9b2" : "#b3c1ba");
    for (let place = 0; place < chains.length; place++) {
      const x = chains.findX(place);
      for (const side of [-1, 1]) {
        const line = createPanel(0.09, 1.1);
        const at: Position = [x + side * 0.72, y + 0.006, z];
        layDown(addDecal(yard, line, paint, at));
      }
    }
  }
}
