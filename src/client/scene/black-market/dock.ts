import type { Object3D } from "three";
import { addCrate } from "../district/props.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addPart,
  addThing,
  layDown,
  type Thing,
} from "../ink/parts.ts";
import { addHangingLamp, addStandingBarrel } from "../minigame/hall-props.ts";
import {
  createBall,
  createBlock,
  createBox,
  createCone,
  createCutout,
  createCylinder,
  createDisc,
  createPanel,
  createRing,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { crateZ, dockFrontZ, stageY, streetY, wallZ } from "./measures.ts";

const dockWidth = 26;
const stripeCount = 44;
/** Leans like everything that is painted on at night. */
const stripeShape: readonly FlatPoint[] = [
  [-0.27, -0.15],
  [0.03, -0.15],
  [0.27, 0.15],
  [-0.03, 0.15],
];

/** The dock behind the market at night. Nothing of this moves. */
export function buildDock(yard: Object3D): void {
  addStreet(yard);
  addWall(yard);
  addDockEdge(yard);
  for (const x of [-2.7, 2.7]) {
    const cable = addHangingLamp(yard, [x, 4.1, -0.9], 0);
    cable.castShadow = false;
  }
  addStores(yard);
  addStage(yard);
  addDealer(yard);
}

/** A container is all it takes to look down on everybody. */
function addStage(yard: Object3D): void {
  const [width, depth] = [3.5, 1.7];
  const stage = addThing(yard, [0, 0, crateZ]);
  const steel = cel("#b4432c");
  addPart(stage, createBox(width, stageY, depth, 0.03), steel, [
    0,
    stageY / 2,
    0,
  ]);
  const ribs = 13;
  for (let rib = 0; rib < ribs; rib++) {
    const x = ((rib + 0.5) / ribs - 0.5) * (width - 0.24);
    const bar = createBlock(0.1, stageY - 0.3, 0.07);
    addPart(stage, bar, cel("#93331f"), [x, stageY / 2, depth / 2 + 0.02]);
  }
  for (const y of [0.09, stageY - 0.07]) {
    const frame = createBlock(width + 0.06, 0.16, depth + 0.08);
    addPart(stage, frame, cel("#7d2a1a"), [0, y, 0]);
  }
  const pool = createDisc(1, 36);
  const light = flat(palette.lampLight, { opacity: 0.4 });
  const spot = [0, stageY + 0.02, 0] as const;
  layDown(addDecal(stage, pool, light, spot)).scale.y = 0.7;
}

function addStreet(yard: Object3D): void {
  const street = createPanel(60, 14);
  const place = [0, streetY, dockFrontZ + 6] as const;
  layDown(addPart(yard, street, cel("#2b4a58"), place));
  // The only good light up here falls on the goods.
  const pool = createDisc(4.6, 52);
  const light = flat(palette.lampLight, { opacity: 0.2 });
  const spot = [0, 0.014, 1] as const;
  layDown(addDecal(yard, pool, light, spot)).scale.y = 0.24;
}

function addWall(yard: Object3D): void {
  const wall = addThing(yard, [0, 0, wallZ]);
  addPart(
    wall,
    createBox(dockWidth, 7, 0.5, 0.03),
    cel("#5b3a4a"),
    [0, 3.5, -0.25],
  );
  const random = createRandom(17);
  for (let brick = 0; brick < 70; brick++) {
    const shape = createPanel(random.between(0.22, 0.42), 0.05);
    const [x, y] = [random.between(-6.5, 6.5), random.between(0.2, 5)];
    addDecal(wall, shape, flat("#3f2635"), [x, y, 0.006]);
  }
  addPart(
    wall,
    createBox(dockWidth, 0.28, 0.6, 0.03),
    cel("#3a2430"),
    [0, 3.35, -0.1],
  );
  addDoor(wall, -4.5, true);
  addDoor(wall, 0, false);
  addDoor(wall, 4.5, true);
}

/** Behind the open ones, somebody still works. Officially. */
function addDoor(wall: Thing, x: number, isOpen: boolean): void {
  addPart(wall, createBox(2.7, 2.85, 0.14, 0.03), cel("#24182a"), [x, 1.42, 0]);
  if (isOpen) {
    const light = createPanel(2.3, 2.6);
    addDecal(wall, light, flat(palette.windowLight), [x, 1.3, 0.08]);
    for (const [left, width, height] of [
      [-0.75, 0.6, 1.5],
      [0, 0.7, 0.8],
      [0.75, 0.62, 1.15],
    ] as const) {
      const goods = createPanel(width, height);
      const place = [x + left, height / 2, 0.09] as const;
      addDecal(wall, goods, flat("#5a2a18"), place);
    }
  }
  const slatCount = isOpen ? 3 : 10;
  for (let slat = 0; slat < slatCount; slat++) {
    const color = slat % 2 ? "#5f7277" : "#6f858b";
    const shape = createBox(2.3, 0.24, 0.07, 0.02);
    addPart(wall, shape, cel(color), [x, 2.55 - slat * 0.26, 0.11]);
  }
}

function addDockEdge(yard: Object3D): void {
  const depth = dockFrontZ - wallZ;
  const dock = addThing(yard, [0, 0, (dockFrontZ + wallZ) / 2]);
  const concrete = cel("#7f8f92");
  const slab = createBox(dockWidth, -streetY, depth, 0.03);
  addPart(dock, slab, concrete, [0, streetY / 2, 0]);
  const front = depth / 2 + 0.008;
  const strip = createPanel(dockWidth, 0.3);
  addDecal(dock, strip, flat(palette.acid), [0, -0.17, front]);
  for (let stripe = 0; stripe < stripeCount; stripe++) {
    const x = ((stripe + 0.5) / stripeCount - 0.5) * dockWidth;
    const place = [x, -0.17, front + 0.004] as const;
    addDecal(dock, createCutout(stripeShape), flat(palette.ink), place);
  }
  // Old tires, because the dealer parks by ear.
  for (const x of [-4.2, -2.4, 2.4, 4.2]) {
    const tire = createRing(0.17, 0.075, 8, 20);
    addPart(dock, tire, cel(palette.rubber), [x, -0.12, depth / 2 + 0.08]);
  }
}

function addStores(yard: Object3D): void {
  for (const [x, y, z, size, turn] of [
    [-4.6, 0, -1.9, 1, 0.2],
    [-5.7, 0, -1.6, 1.05, -0.1],
    [-5.1, 1, -1.8, 0.85, 0.5],
    [4.9, 0, -1.8, 1.05, -0.25],
    [5.9, 0, -1.3, 0.95, 0.15],
  ] as const) {
    addCrate(yard, [x, y, z], size, turn);
  }
  addStandingBarrel(yard, [-5.4, 0, 0.2]);
  addStandingBarrel(yard, [5.3, 0, 0.1]);
}

/** Has never given a name, and nobody has ever asked for one. */
function addDealer(yard: Object3D): void {
  // Close to the goods, and high enough that nobody grabs any.
  const dealer = addThing(yard, [1.32, stageY, crateZ - 0.1], -0.35);
  dealer.scale.setScalar(1.32);
  const coat = cel("#3d3a2e");
  const body = createCylinder(0.2, 0.46, 1.05, 22);
  addPart(dealer, body, coat, [0, 0.54, 0]);
  addPart(dealer, createBall(0.24, 18, 12), cel(palette.ink), [0, 1.18, 0]);
  for (const side of [-1, 1]) {
    // The collar is up, whatever the weather.
    const flap = createBox(0.26, 0.34, 0.06, 0.02);
    const part = addPart(dealer, flap, coat, [side * 0.18, 1.08, 0.1]);
    part.rotation.set(-0.15, side * 0.6, side * -0.25);
    const eye = createDisc(0.042, 10);
    const place = [side * 0.085, 1.23, 0.245] as const;
    addDecal(dealer, eye, flat(palette.acid), place).scale.y = 0.55;
    // One hand in each pocket, or whatever that is.
    const sleeve = createCylinder(0.075, 0.1, 0.55, 12);
    const arm = addPart(dealer, sleeve, coat, [side * 0.34, 0.72, 0.08]);
    arm.rotation.z = side * 0.28;
  }
  addPart(
    dealer,
    createCylinder(0.4, 0.42, 0.05, 24),
    cel("#26231c"),
    [0, 1.38, 0],
  );
  addPart(
    dealer,
    createCylinder(0.2, 0.25, 0.24, 20),
    cel("#26231c"),
    [0, 1.5, 0],
  );
  addPart(
    dealer,
    createCylinder(0.252, 0.256, 0.06, 20),
    cel(palette.rust),
    [0, 1.43, 0],
  );
  const tail = createCone(0.05, 0.7, 8);
  const part = addPart(dealer, tail, cel("#b5706c"), [-0.42, 0.1, -0.12]);
  part.rotation.z = 1.35;
}
