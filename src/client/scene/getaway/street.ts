import type { Object3D } from "three";
import { getaway } from "../../../shared/minigames/getaway.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import { addCrate, createHazardStripes } from "../district/props.ts";
import { sky } from "../district/sky.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addPart,
  addThing,
  layDown,
  type Position,
} from "../ink/parts.ts";
import { addStandingBarrel } from "../minigame/hall-props.ts";
import {
  createBall,
  createBox,
  createCutout,
  createCylinder,
  createPanel,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom, type Random } from "../shapes/random.ts";

/** How far everybody drives until the round is over, and a bit further. */
export const wayToBridge =
  (getaway.roadSpeed * getaway.duration) / stepsPerSecond + 12;
/** The street repeats itself, because nobody has the time to look. */
export const blockLength = 60;
/** Where the first block begins, so that the last one ends at the bridge. */
export const firstBlockZ = blockLength - (wayToBridge % blockLength);
/** So many blocks there are until then. */
export const blockCount = (wayToBridge + firstBlockZ) / blockLength;
const curbOf = (halfWidth: number) => halfWidth + 0.25;

/** One piece of the street, from its origin to the north. */
export function buildStreetBlock(street: Object3D, halfWidth: number): void {
  const curbX = curbOf(halfWidth);
  const random = createRandom(63);
  const middle = -blockLength / 2;
  const road = createPanel(2 * halfWidth + 0.6, blockLength);
  layDown(addPart(street, road, cel("#40505a"), [0, 0, middle]));
  for (const side of [-1, 1]) {
    const walk = createBox(3.4, 0.2, blockLength, 0.02);
    addPart(street, walk, cel("#6f8a86"), [
      side * (curbX + 1.75),
      0.08,
      middle,
    ]);
    for (let stone = 0; stone < 24; stone++) {
      const curb = createBox(0.34, 0.26, 2.42, 0.03);
      const color = stone % 2 ? "#a9b7b0" : "#93a39a";
      const z = -(stone + 0.5) * 2.5;
      addPart(street, curb, cel(color), [side * (curbX + 0.02), 0.1, z]);
    }
    const stripe = createPanel(0.1, blockLength);
    const x = side * (halfWidth - 0.35);
    layDown(addDecal(street, stripe, flat("#c9c1a4"), [x, 0.006, middle]));
  }
  for (let dash = 0; dash < 10; dash++) {
    const stripe = createPanel(0.18, 2.9);
    const z = -(dash + 0.5) * 6;
    layDown(addDecal(street, stripe, flat(palette.bone), [0, 0.008, z]));
  }
  addWear(street, random);
  for (const side of [-1, 1]) {
    let z = 0;
    let number = side > 0 ? 2 : 0;
    for (const length of [13, 10, 14, 11, 12]) {
      const place = [side * (halfWidth + 3.4), 0, z - length / 2] as const;
      buildFacade(street, place, length, number++, random);
      z -= length;
    }
    for (const place of [-9, -29, -49])
      addLamp(street, side * (curbX + 0.7), place);
  }
  addClutter(street, halfWidth);
}

function addWear(street: Object3D, { between }: Random): void {
  for (let mark = 0; mark < 26; mark++) {
    const [x, z] = [between(-4.4, 4.4), -between(1, blockLength - 1)];
    const strip = createPanel(between(0.1, 0.22), between(1.4, 4.5));
    layDown(addDecal(street, strip, flat("#33424b"), [x, 0.004, z]));
  }
  for (const [x, z] of [
    [-2.4, -14],
    [2.1, -37],
    [-1.2, -52],
  ] as const) {
    const cover = createCylinder(0.5, 0.5, 0.03, 22);
    addPart(street, cover, cel(palette.slate), [x, 0, z]);
  }
}

const walls = ["#8a4630", "#5d3440", "#7a3f38", "#4c3a52", "#94573a"] as const;

/** A house that looks at the street, seen while driving past. */
function buildFacade(
  street: Object3D,
  place: Position,
  length: number,
  number: number,
  { between }: Random,
): void {
  // Built like every wall and then turned towards the road.
  const side = Math.sign(place[0]);
  const house = addThing(street, place, (-side * Math.PI) / 2);
  const height = 8 + ((number * 5) % 4) * 1.4;
  const color = walls[number % walls.length] ?? walls[0];
  const body = createBox(length - 0.08, height, 5, 0.04);
  addPart(house, body, cel(color), [0, height / 2, -2.5]);
  const plinth = createBox(length, 0.6, 0.2, 0.03);
  addPart(house, plinth, cel("#3a3340"), [0, 0.4, 0.05]);
  const roof = createBox(length + 0.2, 0.3, 0.5, 0.04);
  addPart(house, roof, cel("#33262f"), [0, height, 0.1]);
  const columns = Math.floor(length / 3);
  for (let column = 0; column < columns; column++) {
    const x = (column - (columns - 1) / 2) * 3;
    const isDoor = column === number % columns;
    if (isDoor) buildShutter(house, x, number);
    else addWindow(house, x, 2.2, (number + column) % 3);
    addWindow(house, x, 5.3, (number * 2 + column + 1) % 3);
  }
  if (number % 2 === 0) addSign(house, between(-1, 1), number);
  if (side > 0) return;
  // The sun is low. Houses in front of it would hide half the road in the dark,
  // and everything that lies there as well.
  house.traverse((part) => {
    part.castShadow = false;
  });
}

function addWindow(house: Object3D, x: number, y: number, light: number): void {
  addPart(house, createBox(1.6, 1.7, 0.12, 0.03), cel("#2a2030"), [x, y, 0.03]);
  const color = ["#2a4a5c", palette.windowLight, palette.sunset][light] ?? "";
  for (const side of [-1, 1]) {
    for (const row of [-1, 1]) {
      addDecal(house, createPanel(0.62, 0.68), flat(color), [
        x + side * 0.37,
        y + row * 0.4,
        0.1,
      ]);
    }
  }
}

function buildShutter(house: Object3D, x: number, number: number): void {
  addPart(house, createBox(2.5, 2.9, 0.14, 0.03), cel("#2a2030"), [
    x,
    1.45,
    0.03,
  ]);
  const colors = ["#8fa3a8", "#7d9197"];
  for (let slat = 0; slat < 9; slat++) {
    const part = createBox(2.2, 0.27, 0.08, 0.02);
    addPart(house, part, cel(colors[slat % 2] ?? ""), [
      x,
      0.35 + slat * 0.29,
      0.1,
    ]);
  }
  const color = [palette.rust, palette.teal, palette.acid][number % 3];
  const cloth = createBox(2.7, 0.08, 1.2, 0.02);
  const roof = addPart(house, cloth, cel(color ?? palette.rust), [x, 3, 0.6]);
  roof.rotation.x = 0.4;
}

/** Light without any text, because nobody could read it at that speed. */
function addSign(house: Object3D, x: number, number: number): void {
  const sign = addThing(house, [x, 3.75, 0.9]);
  addPart(sign, createBox(0.24, 1.7, 1.3, 0.04), cel(palette.signboard));
  const color = [palette.neonOrange, palette.neonBlue, palette.neonGreen][
    (number / 2) % 3
  ];
  for (const side of [-1, 1]) {
    for (const [y, width] of [
      [0.45, 0.8],
      [0.05, 0.5],
      [-0.4, 0.9],
    ] as const) {
      const tube = createBox(0.05, 0.13, width, 0.02);
      addDecal(sign, tube, flat(color ?? palette.neonBlue), [
        side * 0.14,
        y,
        0,
      ]);
    }
  }
}

function addLamp(street: Object3D, x: number, z: number): void {
  const side = Math.sign(x);
  const lamp = addThing(street, [x, 0.18, z]);
  const iron = cel("#2f2a38");
  addPart(lamp, createCylinder(0.07, 0.11, 5.4, 12), iron, [0, 2.7, 0]);
  addPart(lamp, createBox(1.5, 0.1, 0.1, 0.03), iron, [-side * 0.65, 5.35, 0]);
  addPart(lamp, createBox(0.7, 0.15, 0.3, 0.05), iron, [-side * 1.35, 5.28, 0]);
  addDecal(lamp, createBall(0.14, 12, 8), flat(palette.lampCore), [
    -side * 1.35,
    5.18,
    0,
  ]);
  const cone: FlatPoint[] = [
    [-0.25, 0],
    [0.25, 0],
    [1.7, -5.3],
    [-1.7, -5.3],
  ];
  const light = flat(palette.lampLight, { opacity: 0.13 });
  addDecal(lamp, createCutout(cone), light, [-side * 1.35, 5.15, 0]);
}

function addClutter(street: Object3D, halfWidth: number): void {
  const moveOut = (x: number) => x + Math.sign(x) * (halfWidth - 5);
  for (const [x, z, size, turn] of [
    [-7.4, -5, 1, 0.2],
    [-7.2, -6.2, 0.8, -0.3],
    [7.3, -21, 1, 0.3],
    [7.5, -22.3, 0.9, -0.1],
    [-7.5, -43, 1.1, 0.1],
  ] as const) {
    addCrate(street, [moveOut(x), 0.18, z], size, turn);
  }
  for (const [x, z] of [
    [7.2, -41],
    [7.9, -42],
    [-7.3, -24],
  ] as const) {
    addStandingBarrel(street, [moveOut(x), 0.18, z]);
  }
}

/** Far away and always at the same distance, like every evening. */
export function buildEvening(evening: Object3D): void {
  const picture = flat("#ffffff", { drawing: sky });
  addDecal(evening, createPanel(190, 107), picture, [0, 6, 0]);
  const ground = createPanel(190, 40);
  addDecal(evening, ground, flat("#40505a"), [0, -19.6, 0.2]);
}

/** The bridge at the end, which is about to go up. */
export function buildBridge(bridge: Object3D, halfWidth: number): void {
  const curbX = curbOf(halfWidth);
  const deck = createPanel(2 * halfWidth + 0.6, 90);
  layDown(addPart(bridge, deck, cel("#4f4a56"), [0, 0.012, -45]));
  const water = createPanel(160, 110);
  layDown(addPart(bridge, water, cel(palette.water), [0, -0.05, -62]));
  const stripes = createHazardStripes(2 * halfWidth + 2.4, 0.9, 20);
  for (const side of [-1, 1]) {
    const tower = createBox(1.5, 9, 1.8, 0.08);
    addPart(bridge, tower, cel("#7d8f8a"), [side * (curbX + 1), 4.5, -0.8]);
    const cap = createBox(1.9, 0.4, 2.2, 0.05);
    addPart(bridge, cap, cel(palette.rust), [side * (curbX + 1), 9.1, -0.8]);
    const lamp = createBall(0.24, 14, 10);
    addPart(bridge, lamp, flat("#ff4a2a"), [side * (curbX + 1), 6.6, 0.2]);
    const rail = createBox(0.3, 0.9, 90, 0.04);
    addPart(bridge, rail, cel(palette.rust), [side * (curbX + 0.3), 0.5, -46]);
  }
  const beam = createBox(2 * halfWidth + 3.6, 1.2, 0.8, 0.06);
  addPart(bridge, beam, cel(palette.rust), [0, 7.4, -0.8]);
  const banner = createPanel(2 * halfWidth + 2.4, 0.9);
  addDecal(
    bridge,
    banner,
    cel("#ffffff", { drawing: stripes }),
    [0, 7.4, -0.38],
  );
  const line = createPanel(2 * halfWidth, 0.7);
  layDown(addDecal(bridge, line, flat(palette.acid), [0, 0.02, 0]));
}

/** The part of the bridge that goes up. Its origin is the hinge. */
export function buildLeaf(leaf: Object3D, halfWidth: number): void {
  const plate = createBox(2 * halfWidth + 1, 0.5, 14, 0.05);
  addPart(leaf, plate, cel("#5a5563"), [0, -0.24, -7]);
  const stripes = createHazardStripes(2 * halfWidth, 1.2, 14);
  const end = createPanel(2 * halfWidth, 1.2);
  const paint = cel("#ffffff", { drawing: stripes });
  layDown(addDecal(leaf, end, paint, [0, 0.03, -12.9]));
  for (const x of [-3, 0, 3]) {
    const mark = createPanel(0.3, 9);
    layDown(addDecal(leaf, mark, flat(palette.bone), [x, 0.03, -5.4]));
  }
}
