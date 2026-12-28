import { type Object3D, Vector3 } from "three";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addGroup,
  addPart,
  addRod,
  addThing,
  type Thing,
} from "../ink/parts.ts";
import {
  createBall,
  createBlock,
  createBox,
  createCone,
  createCylinder,
  createDisc,
  createSlab,
  type FlatPoint,
} from "../shapes/geometries.ts";
import {
  addBarrel,
  addBin,
  addBollard,
  addBottles,
  addCable,
  addCableDrum,
  addCat,
  addCoil,
  addFishBone,
  addGoods,
  addLaundry,
  addManhole,
  addPallets,
  addPatch,
  addSacks,
  addScraps,
  addTrashBags,
} from "./clutter.ts";
import {
  addGiantFries,
  addGiantTurnip,
  addLighthouse,
  addScrapGiant,
  addThermometer,
  addWindPump,
} from "./landmarks.ts";
import {
  createBlinkingLights,
  createCatTail,
  createDuck,
  createGulls,
  createRunningRat,
  createSteam,
  createSunflowerWheel,
  createSwingingContainer,
  createWaterLights,
  type Mover,
} from "./life.ts";
import { addWheel } from "./props.ts";
import { addWallArt } from "./wall-art.ts";

/**
 * Everything that makes the district look inhabited. South of the pads, nothing
 * may be higher than a knee, or it would hide whoever stands there.
 * @returns what moves on its own.
 */
export function buildDetails(district: Object3D): Mover[] {
  // Neighbors lie on different heaps, so that each gets a line of its own.
  const heaps = [
    addThing(district),
    addThing(district),
    addThing(district),
  ] as const;
  return [
    ...furnishMarket(district, heaps),
    ...furnishColdStore(district, heaps),
    ...furnishPort(district, heaps),
    ...furnishGreenhouse(district, heaps),
    ...furnishFoodAlley(district, heaps),
    ...furnishScrapyard(district, heaps),
    ...furnishCanal(district, heaps),
    ...buildRailway(district, heaps),
  ];
}

type Heaps = readonly [Thing, Thing, Thing];

function furnishMarket(district: Object3D, [one, two, three]: Heaps): Mover[] {
  addGiantTurnip(district, [-4.6, 4.45, -5.25]);
  const wall = -5.27;
  addWallArt(district, "CABBAGE_RULES", 2.9, [1.15, 3.1, wall], 0.05);
  addWallArt(district, "STEW", 0.8, [-6.65, 2.7, wall], -0.06);
  addWallArt(district, "WANTED", 0.8, [-3.35, 2.75, wall], 0.04);
  addWallArt(district, "TAG", 0.95, [5.65, 3.1, wall], 0.1);
  addWallArt(district, "MISSING", 0.8, [9.4, 2.9, wall], -0.05);

  addSacks(one, [-3.35, 0.9, -4.6]);
  addBarrel(two, [-6.4, 0.9, -4.7], palette.teal);
  addBarrel(three, [-7.05, 0.9, -4.55], palette.rust);
  addGoods(one, [-5.1, 0.9, -4.6], "CARROTS", 0.1);
  addTrashBags(one, [7.95, 0, 1.25], 0.3);
  addBottles(two, [0.65, 0, 1.85]);
  addPallets(three, [-11.6, 0, -1.9], 3, 0.1);
  addCableDrum(district, [11.1, 0, -2.7], palette.orange);
  addCat(district, [-2.05, 2, 1], -0.2, "#e08a34", "SITS");
  addCat(district, [6.2, 2.02, 1.35], 0.2, "#2a2430", "SLEEPS");

  addManhole(district, -3.55, 6.2);
  addManhole(district, 6.6, 6.25);
  addFishBone(district, -6, 6.35, 0.4);
  const mess = { x: 0, z: 6.1, width: 19, depth: 1, count: 30, seed: 31 };
  addScraps(district, mess);
  addScraps(district, { ...mess, z: 1.9, depth: 1, seed: 37 });
  addCable(district, [
    [2.55, 0.03, -1.4],
    [2.3, 0.03, -0.2],
    [3, 0.03, 0.5],
    [2.6, 0.03, 1.9],
    [3.4, 0.03, 2.3],
  ]);
  const chimney = addThing(district, [-9.3, 4.2, -6]);
  const brick = cel("#6b3a44");
  addPart(chimney, createBox(0.8, 1.7, 0.8, 0.04), brick, [0, 0.85, 0]);
  addPart(chimney, createBox(1, 0.2, 1, 0.03), cel("#3a2430"), [0, 1.75, 0]);
  return [
    ...createSteam(district, [-9.3, 6.3, -6], 0.75, 2.6),
    createCatTail(district, [5.75, 2.12, 2.22]),
  ];
}

function furnishColdStore(
  district: Object3D,
  [one, two, three]: Heaps,
): Mover[] {
  addThermometer(district, [-11.85, 0, -5]);
  const wall = -3.78;
  addWallArt(district, "NO_FRUIT", 1.5, [-20.5, 2.5, wall], 0.05);
  addWallArt(district, "MISSING", 0.85, [-16.9, 2.2, wall], -0.05);
  const snow = "#d8e9ec";
  addPatch(district, [-23.6, 0.007, -2.7], 1.7, snow);
  addPatch(district, [-15.2, 0.007, -2.9], 1.5, snow);
  addPatch(district, [-18.2, 0.007, 2.4], 1.1, snow);
  addPatch(district, [-12.7, 0.007, 0.2], 1.1, snow);
  addGoods(one, [-20.5, 0, -3.1], "FISH", 0.1);
  addGoods(two, [-20.4, 0.42, -3.15], "FISH", -0.2);
  addGoods(three, [-16.9, 0, -3.1], "TOMATOES", 0.15);
  addBarrel(two, [-13.2, 0, -2.4], palette.blue, true);
  addCoil(one, [-24.2, 0, -1.6], palette.orange);
  addBollard(one, -21.5, 6.6);
  addBollard(one, -14.6, 6.6);
  addScraps(district, {
    ...{ x: -18.6, z: 6.2, width: 9, depth: 0.7 },
    ...{ count: 12, seed: 41 },
  });
  addWallArt(district, "LEEK", 3.4, [-17.6, -0.6, 7.37], 0.02);
  buildSnowman(district);
  return createSteam(district, [-19.9, 4.9, -5.2], 0.6, 1.9, "#d8f4fb");
}

/** Somebody's idea of a joke, in a town where carrots are citizens. */
function buildSnowman(district: Object3D): void {
  const snowman = addThing(district, [-23.7, 0, 0.9], 0.25);
  const snow = cel("#eef8fa");
  addPart(snowman, createBall(0.52, 18, 12), snow, [0, 0.44, 0]);
  addPart(snowman, createBall(0.38, 18, 12), snow, [0, 1.12, 0]);
  addPart(snowman, createBall(0.28, 18, 12), snow, [0, 1.64, 0]);
  const nose = createCone(0.08, 0.5, 10);
  addPart(snowman, nose, cel(palette.orange), [0, 1.62, 0.46]).rotation.x =
    Math.PI / 2;
  for (const side of [-1, 1]) {
    const eye = createBall(0.045, 8, 6);
    addDecal(snowman, eye, flat(palette.ink), [side * 0.1, 1.73, 0.25]);
    const shoulder = new Vector3(side * 0.34, 1.2, 0);
    const hand = new Vector3(side * 0.88, 1.5, 0.1);
    addRod(snowman, shoulder, hand, [0.035, 0.02], cel(palette.darkPlank));
  }
  const pot = createCylinder(0.27, 0.24, 0.32, 18);
  addPart(snowman, pot, cel(palette.slate), [0.03, 2, 0]).rotation.z = -0.15;
}

function furnishPort(district: Object3D, [one, two, three]: Heaps): Mover[] {
  const lighthouse = { x: 28.5, z: -1.8 };
  addLighthouse(district, [lighthouse.x, 0, lighthouse.z]);
  addWallArt(district, "TAG", 0.95, [16, 0.76, -0.69], -0.06);
  addWallArt(district, "SALAD", 2.9, [22.4, 0.78, -0.79], 0.03);
  addWallArt(district, "PEAS", 2.9, [22.5, -0.6, 7.37], -0.02);
  addPallets(one, [18.9, 0, 1.1], 4);
  addGoods(two, [18.9, 0.8, 1.1], "FISH", 0.2);
  addBarrel(two, [20.3, 0, 0.6], palette.rust);
  addBarrel(three, [21.05, 0, 0.8], palette.teal);
  addBarrel(one, [20.7, 0, 1.45], palette.acid, true);
  addSacks(two, [23.4, 0, 0.6], -0.2);
  addCoil(three, [16.6, 0, 1], palette.palePlank);
  addTrashBags(two, [14.3, 0, 0.5], 0.4);
  for (const x of [13.4, 17.3, 22.6]) addBollard(one, x, 6.6);
  addCoil(two, [18.1, 0, 6.45], palette.palePlank);
  addFishBone(district, 20.6, 6.2, -0.3);
  addPatch(district, [24, 0.007, 2], 0.8, "#2b3a44");
  addScraps(district, {
    ...{ x: 18.5, z: 6.2, width: 11, depth: 0.8 },
    ...{ count: 16, seed: 43 },
  });
  addCable(district, [
    [13.4, 0.03, -4],
    [13.9, 0.03, -1],
    [15.6, 0.03, 0.3],
    [17.6, 0.03, 0.1],
    [19.4, 0.03, -0.4],
  ]);
  return [
    createSwingingContainer(district),
    createGulls(district),
    createBlinkingLights(
      district,
      [[lighthouse.x, 6.3, lighthouse.z + 0.62]],
      0.42,
      "#fffbe0",
      4,
    ),
  ];
}

function furnishGreenhouse(
  district: Object3D,
  [one, two, three]: Heaps,
): Mover[] {
  const pump = { x: -12.45, z: 13.35, height: 2.55 };
  addWindPump(district, [pump.x, 0, pump.z], pump.height);
  buildScarecrow(district);
  addGoods(one, [-26.2, 0, 13], "TOMATOES", 0.1);
  addGoods(two, [-21.6, 0, 19.7], "CABBAGES", 0.15);
  addSacks(three, [-26.3, 0, 14], 0.2);
  for (let row = 0; row < 3; row++) {
    for (let head = 0; head < 7; head++) {
      const color = (head + row) % 3 ? "#86b04a" : palette.leaf;
      const heap = row % 2 ? two : one;
      const cabbage = addGroup(heap, [
        -18.2 + head * 0.85,
        0,
        20.8 + row * 0.8,
      ]);
      addPart(cabbage, createBall(0.25, 10, 8), cel(color), [0, 0.2, 0]);
      const leaves = createCone(0.4, 0.22, 7);
      const paint = cel(palette.darkLeaf);
      addPart(cabbage, leaves, paint, [0, 0.1, 0]).rotation.x = Math.PI;
    }
  }
  for (const [x, z] of [
    [-16.6, 19.7],
    [-14.2, 18.8],
    [-22.2, 18.3],
    [-26.3, 15.3],
    [-20.3, 19.2],
  ] as const) {
    addTuft(three, x, z);
  }
  addPatch(district, [-14, 0.007, 18.9], 0.8, "#5a4a30");
  return [
    createSunflowerWheel(district, [pump.x, pump.height, pump.z + 0.8]),
    ...createSteam(district, [-19.7, 0.9, 20.4], 0.3, 1.1, "#c8d48a"),
  ];
}

function addTuft(parent: Object3D, x: number, z: number): void {
  for (const lean of [-0.5, 0, 0.5]) {
    const blade = createCone(0.06, 0.42, 4);
    const part = addPart(parent, blade, cel(palette.leaf), [
      x + lean * 0.2,
      0.18,
      z,
    ]);
    part.rotation.z = -lean;
  }
}

/** It keeps birds away, and debtors. */
function buildScarecrow(district: Object3D): void {
  const scarecrow = addThing(district, [-26.9, 0, 18.6], 0.3);
  const wood = cel(palette.darkPlank);
  addRod(scarecrow, new Vector3(), new Vector3(0, 1.9, 0), 0.05, wood);
  const [left, right] = [new Vector3(-0.8, 1.3, 0), new Vector3(0.8, 1.35, 0)];
  addRod(scarecrow, left, right, 0.045, wood);
  const coat: FlatPoint[] = [
    [-0.7, 0.1],
    [0.7, 0.14],
    [0.68, -0.2],
    [0.3, -0.16],
    [0.42, -0.8],
    [0.12, -0.66],
    [-0.1, -0.86],
    [-0.4, -0.7],
    [-0.28, -0.16],
    [-0.7, -0.2],
  ];
  const cloth = createSlab(coat, 0.16);
  addPart(scarecrow, cloth, cel(palette.navy), [0, 1.32, -0.08]);
  const head = addPart(
    scarecrow,
    createBall(0.27, 14, 10),
    cel("#c4a670"),
    [0, 1.75, 0],
  );
  head.scale.y = 1.15;
  for (const side of [-1, 1]) {
    const button = createDisc(0.045, 8);
    addDecal(scarecrow, button, flat(palette.ink), [side * 0.1, 1.8, 0.275]);
  }
  const brim = createCylinder(0.48, 0.48, 0.05, 16);
  addPart(scarecrow, brim, wood, [0, 2, 0]).rotation.z = 0.12;
  const hat = createCylinder(0.2, 0.27, 0.3, 14);
  addPart(scarecrow, hat, wood, [-0.03, 2.16, 0]).rotation.z = 0.12;
}

function furnishFoodAlley(
  district: Object3D,
  [one, two, three]: Heaps,
): Mover[] {
  addGiantFries(district, [-1.85, 0, 13.65]);
  addWallArt(district, "MENU", 0.52, [-4.15, 0.44, 14.84]);
  addWallArt(district, "WANTED", 0.52, [8.7, 0.44, 15.14], 0.05);
  addWallArt(district, "STEW", 0.52, [-8.9, 0.44, 15.14], -0.04);
  addWallArt(district, "MISSING", 0.52, [5.2, 0.44, 14.84], 0.03);
  addBin(one, [6.25, 0, 14.75], 0.4);
  addBin(two, [-6.45, 0, 14.75], -0.3);
  addTrashBags(three, [-6.6, 0, 13.6], 0.2);
  addBottles(one, [2.7, 0, 13.7]);
  addBottles(two, [-10.1, 0, 15.95]);
  addPallets(one, [10, 0, 13.55], 5, 0.1);
  addSacks(three, [10, 1, 13.55], 0.2);
  addPatch(district, [6.2, 0.007, 19.2], 0.7, "#3a3048");
  addFishBone(district, 0.4, 19.6, 0.7);
  addFishBone(district, -7.7, 19.9, -0.5);
  addScraps(district, {
    ...{ x: 0, z: 20, width: 19, depth: 1.6 },
    ...{ count: 34, seed: 47 },
  });
  addCable(district, [
    [3.05, 0.03, 15.4],
    [2.7, 0.03, 14.9],
    [3, 0.03, 14.3],
    [3.4, 0.03, 13.9],
  ]);
  // The kitchen of the stalls gets rid of its steam behind the awnings.
  const iron = cel(palette.slate);
  for (const [x, z] of [
    [-9, 13.95],
    [5.3, 13.65],
  ] as const) {
    const pipe = addThing(district, [x, 0, z]);
    addPart(pipe, createCylinder(0.13, 0.13, 3, 12), iron, [0, 1.5, 0]);
    addPart(pipe, createCone(0.27, 0.24, 12), iron, [0, 3.12, 0]);
  }
  return [
    ...createSteam(district, [-9, 3.4, 13.95], 0.42, 1.5),
    ...createSteam(district, [5.3, 3.4, 13.65], 0.42, 1.5),
  ];
}

function furnishScrapyard(
  district: Object3D,
  [one, two, three]: Heaps,
): Mover[] {
  const { eyes, eyeRadius } = addScrapGiant(district, [15.75, 0, 13.35]);
  const sign = addThing(district, [22.4, 0, 12.95]);
  for (const x of [-1.1, 1.1]) {
    const post = createBlock(0.12, 3, 0.12);
    addPart(sign, post, cel(palette.iron), [x, 1.5, 0]);
  }
  addPart(
    sign,
    createBox(2.9, 0.98, 0.1, 0.03),
    cel(palette.iron),
    [0, 2.7, 0],
  );
  addWallArt(sign, "SCRAP", 2.75, [0, 2.7, 0.07]);
  buildWashingMachine(one, 26.85, 13.7, 0);
  buildWashingMachine(two, 27.6, 13.75, 0.15);
  buildWashingMachine(three, 27.2, 13.7, -0.1, 0.85);
  addBarrel(one, [26.9, 0, 15], palette.acid, true);
  addBarrel(two, [10.9, 0, 13.5], palette.rust);
  addPatch(district, [20.4, 0.007, 19.7], 0.85, "#3d2f28");
  addPatch(district, [12.6, 0.007, 14.9], 0.7, "#3d2f28");
  addPatch(district, [23.4, 0.007, 18.7], 0.6, "#3d2f28");
  const mess = { x: 19, z: 19.9, width: 14, depth: 1.8, count: 26, seed: 53 };
  addScraps(district, mess);
  addScraps(district, { ...mess, z: 15, depth: 0.8, count: 14, seed: 59 });
  addCoil(three, [21.9, 0, 19.3], palette.red);
  return [
    createBlinkingLights(district, eyes, eyeRadius, palette.lampLight, 6),
  ];
}

function buildWashingMachine(
  parent: Object3D,
  x: number,
  z: number,
  turn: number,
  y = 0,
): void {
  const machine = addGroup(parent, [x, y, z]);
  machine.rotation.y = turn;
  const tin = cel(palette.bone);
  addPart(machine, createBox(0.7, 0.85, 0.65, 0.05), tin, [0, 0.43, 0]);
  addDecal(machine, createDisc(0.24, 18), cel(palette.slate), [0, 0.4, 0.33]);
  addDecal(machine, createDisc(0.17, 18), flat(palette.ink), [0, 0.4, 0.335]);
  addDecal(machine, createDisc(0.05, 8), flat(palette.red), [0.22, 0.75, 0.33]);
}

function furnishCanal(district: Object3D, [one, two]: Heaps): Mover[] {
  addWallArt(district, "SNITCH", 2.9, [-7.5, -0.58, 7.37], 0.02);
  // The washing of whoever lives on the barge.
  const [stern, bow] = [-13.9, -9.9];
  const wood = cel(palette.darkPlank);
  for (const [x, foot] of [
    [stern, 0.7],
    [bow, -0.3],
  ] as const) {
    addRod(two, new Vector3(x, foot, 9.9), new Vector3(x, 2, 9.9), 0.05, wood);
  }
  addLaundry(
    one,
    [stern, 1.95, 9.95],
    [bow, 1.95, 9.95],
    [palette.red, palette.navy, palette.bone, palette.acid],
  );
  return [
    createWaterLights(district),
    createRunningRat(district),
    createDuck(district, [4, -0.93, 9.3]),
  ];
}

/** Beyond the last street, only to be seen on the map. */
function buildRailway(district: Object3D, [one, two]: Heaps): Mover[] {
  const z = 24.6;
  for (let sleeper = 0; sleeper < 84; sleeper++) {
    const beam = createBlock(0.3, 0.1, 1.8);
    addPart(one, beam, cel(palette.oldWood), [-36 + sleeper * 0.87, 0.05, z]);
  }
  for (const side of [-0.55, 0.55]) {
    const rail = createBlock(74, 0.14, 0.1);
    addPart(two, rail, cel(palette.steel), [0, 0.17, z + side]);
  }
  addTankWagon(district, 13.5, z);
  addHopperWagon(district, 7.4, z, palette.rust);
  addHopperWagon(district, -23, z, palette.navy);
  return [];
}

function addWheels(wagon: Object3D): void {
  addPart(wagon, createBlock(5, 0.25, 1.3), cel(palette.iron), [0, 0.75, 0]);
  for (const x of [-1.8, -0.9, 0.9, 1.8]) {
    const tire = { radius: 0.38, width: 0.14, sides: 16 };
    addWheel(wagon, [x, 0.6, 0.6], tire, { radius: 0.12, width: 0.2 });
  }
}

function addTankWagon(district: Object3D, x: number, z: number): void {
  const wagon = addThing(district, [x, 0, z]);
  addWheels(wagon);
  const tank = createCylinder(0.72, 0.72, 4.6, 24);
  addPart(wagon, tank, cel("#cfd2c4"), [0, 1.55, 0]).rotation.z = Math.PI / 2;
  for (const side of [-1.6, 1.6]) {
    const hoop = createCylinder(0.75, 0.75, 0.12, 24);
    addPart(wagon, hoop, cel(palette.slate), [side, 1.55, 0]).rotation.z =
      Math.PI / 2;
  }
  addPart(
    wagon,
    createCylinder(0.3, 0.3, 0.3, 16),
    cel(palette.slate),
    [0, 2.35, 0],
  );
  const plate = createBox(2.05, 0.8, 0.08, 0.02);
  addPart(wagon, plate, cel(palette.iron), [0, 1.55, 0.74]);
  addWallArt(wagon, "VINEGAR", 1.9, [0, 1.55, 0.79]);
}

function addHopperWagon(
  district: Object3D,
  x: number,
  z: number,
  color: string,
): void {
  const wagon = addThing(district, [x, 0, z]);
  addWheels(wagon);
  addPart(wagon, createBox(4.6, 0.75, 1.4, 0.04), cel(color), [0, 1.25, 0]);
  for (let rib = 0; rib < 6; rib++) {
    addPart(wagon, createBlock(0.12, 0.8, 0.08), cel(palette.iron), [
      -2.1 + rib * 0.84,
      1.25,
      0.72,
    ]);
  }
  for (let potato = 0; potato < 11; potato++) {
    const color = potato % 3 ? palette.palePlank : palette.plank;
    addPart(wagon, createBall(0.33, 10, 7), cel(color), [
      -2 + potato * 0.4,
      1.62 + (potato % 3) * 0.06,
      (potato % 2) * 0.5 - 0.25,
    ]);
  }
}
