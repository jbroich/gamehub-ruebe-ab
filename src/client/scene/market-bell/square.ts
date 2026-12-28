import { type Object3D, Vector3 } from "three";
import {
  addCrate,
  addLightOnGround,
  createHazardStripes,
} from "../district/props.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addGroup,
  addPart,
  addRod,
  addThing,
  layDown,
} from "../ink/parts.ts";
import {
  createBall,
  createBox,
  createCutout,
  createCylinder,
  createPanel,
  createRing,
  createSlab,
  createTube,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { marketBell } from "../../../shared/minigames/market-bell.ts";
import { beamY, bulbHeights, fakeX, frameZ, postX, wallZ } from "./measures.ts";

/** The square in front of the hall. Nothing in here moves. */
export function buildSquare(square: Object3D): void {
  buildGround(square);
  buildHall(square);
  buildFrame(square);
  buildStall(square, -5.3, ["#c9402a", palette.bone], 0.16);
  buildStall(square, 5.4, ["#2f7f92", palette.bone], -0.18);
  buildLights(square);
  buildGoods(square);
}

function buildGround(square: Object3D): void {
  const street = createPanel(46, 26);
  layDown(addPart(square, street, cel("#41677a"), [0, 0, wallZ + 12]));
  const { between, pick } = createRandom(21);
  // Cobbles that stick out, the rest is up to everybody's imagination.
  for (let stone = 0; stone < 64; stone++) {
    const width = between(0.22, 0.42);
    const depth = between(0.1, 0.17);
    const corners: FlatPoint[] = [
      [-width / 2, -depth / 2],
      [width / 2 - 0.04, -depth / 2],
      [width / 2, depth / 2 - 0.03],
      [-width / 2 + 0.05, depth / 2],
    ];
    const color = pick(["#547d8e", "#365a6c", "#4b7385"]);
    const place = [between(-6.5, 6.5), 0.004, between(-3.6, 4.6)] as const;
    layDown(addDecal(square, createCutout(corners), cel(color), place));
  }
  // Somebody drew with chalk where to stand, and where not to go.
  const chalk = flat("#d9e2d6");
  for (const x of [-marketBell.homeX, marketBell.homeX]) {
    const ring = createRing(0.68, 0.035, 4, 30);
    layDown(addDecal(square, ring, chalk, [x, 0.01, 0])).scale.set(
      1,
      0.85,
      0.05,
    );
  }
  for (let dash = 0; dash < 5; dash++) {
    const line = createPanel(0.07, 0.3);
    layDown(addDecal(square, line, chalk, [0, 0.01, -1 + dash * 0.52]));
  }
}

function buildHall(square: Object3D): void {
  const hall = addThing(square, [0, 0, wallZ]);
  addPart(hall, createBox(30, 5.6, 1, 0.03), cel("#7d4232"), [0, 2.8, -0.5]);
  addPart(
    hall,
    createBox(30.4, 0.3, 1.5, 0.03),
    cel("#3a2430"),
    [0, 5.7, -0.5],
  );
  const { between } = createRandom(17);
  for (let brick = 0; brick < 90; brick++) {
    const shape = createPanel(between(0.28, 0.55), 0.06);
    const place = [between(-11, 11), between(0.4, 5.4), 0.006] as const;
    addDecal(hall, shape, flat(brick % 3 ? "#5e2c28" : "#96563f"), place);
  }
  for (const [x, isOpen] of [
    [-7.4, false],
    [-2.9, true],
    [2.9, true],
    [7.4, false],
  ] as const) {
    addGate(hall, x, isOpen);
  }
  const sky = createPanel(70, 14);
  addPart(square, sky, flat("#4a2038"), [0, 12, wallZ - 3]).castShadow = false;
  const glow = createPanel(70, 3.4);
  addPart(square, glow, flat("#96301f"), [0, 6.6, wallZ - 2.9]).castShadow =
    false;
  const sawtooth: FlatPoint[] = [
    [0, 0],
    [3.4, 0],
    [3.4, 1.2],
  ];
  for (let tooth = 0; tooth < 9; tooth++) {
    const color = tooth % 2 ? "#5b3340" : "#6b3a44";
    addPart(square, createSlab(sawtooth, 1.2), cel(color), [
      -15.3 + tooth * 3.4,
      5.8,
      wallZ - 1.4,
    ]);
  }
}

/** Behind the open ones, the night shift is still at work. */
function addGate(hall: Object3D, x: number, isOpen: boolean): void {
  const frame = createBox(3, 3.3, 0.2, 0.03);
  addPart(hall, frame, cel("#2a1c26"), [x, 1.6, 0.02]);
  const slats = isOpen ? 3 : 12;
  for (let slat = 0; slat < slats; slat++) {
    const color = slat % 2 ? "#7d9196" : palette.steel;
    const board = createBox(2.6, 0.25, 0.08, 0.02);
    addPart(hall, board, cel(color), [x, 3 - slat * 0.26, 0.14]);
  }
  if (!isOpen) return;
  const opening = 2.36;
  addDecal(hall, createPanel(2.6, opening), flat(palette.windowLight), [
    x,
    opening / 2,
    0.13,
  ]);
  const floor = createPanel(2.6, 0.6);
  addDecal(hall, floor, flat(palette.lampCore), [x, 0.3, 0.135]);
  for (const [offset, width, height] of [
    [-0.9, 0.7, 1.1],
    [-0.25, 0.55, 0.6],
    [0.75, 0.8, 1.5],
  ] as const) {
    const goods = createPanel(width, height);
    const place = [x + offset, height / 2, 0.14] as const;
    addDecal(hall, goods, flat("#6b3418"), place);
  }
}

/** Two posts and a beam. What hangs from it moves, so it is built elsewhere. */
function buildFrame(square: Object3D): void {
  const frame = addThing(square, [0, 0, frameZ]);
  const wood = cel("#8a5a30");
  const dark = cel("#6b4529");
  for (const side of [-1, 1]) {
    const x = side * postX;
    addPart(frame, createBox(0.24, beamY, 0.24, 0.02), wood, [x, beamY / 2, 0]);
    addPart(frame, createBox(0.7, 0.18, 0.7, 0.03), dark, [x, 0.09, 0]);
    const foot = new Vector3(x - side * 0.1, beamY - 0.85, 0);
    const top = new Vector3(x - side * 0.85, beamY - 0.05, 0);
    addRod(frame, foot, top, 0.06, dark);
    for (const y of bulbHeights) {
      const socket = createCylinder(0.1, 0.12, 0.1, 14);
      const part = addPart(frame, socket, cel(palette.iron), [x, y, 0.16]);
      part.rotation.x = Math.PI / 2;
    }
  }
  const beam = createBox(2 * postX + 0.9, 0.26, 0.3, 0.02);
  addPart(frame, beam, wood, [0, beamY, 0]);
  const stripes = createHazardStripes(2 * postX - 0.2, 0.14, 22);
  const strip = createPanel(2 * postX - 0.2, 0.14);
  addDecal(frame, strip, cel("#ffffff", { drawing: stripes }), [
    0,
    beamY,
    0.156,
  ]);
  for (const x of [-fakeX, 0, fakeX]) {
    const eye = createRing(0.08, 0.025, 6, 14);
    addPart(frame, eye, cel(palette.iron), [x, beamY - 0.18, 0]);
  }
}

/** A roof of cloth in two colors above a table that has seen worse. */
function buildStall(
  square: Object3D,
  x: number,
  [first, second]: readonly [string, string],
  turn: number,
): void {
  const stall = addThing(square, [x, 0, -2.7], turn);
  const wood = cel("#7d5226");
  for (const side of [-1, 1]) {
    for (const [z, height] of [
      [-0.8, 2.95],
      [0.8, 2.35],
    ] as const) {
      const post = createBox(0.1, height, 0.1, 0.01);
      addPart(stall, post, wood, [side * 1.55, height / 2, z]);
    }
  }
  addPart(
    stall,
    createBox(3.3, 0.1, 1.3, 0.02),
    cel(palette.plank),
    [0, 0.95, 0.1],
  );
  addPart(stall, createBox(3.2, 0.7, 0.08, 0.01), cel(first), [0, 0.56, 0.72]);
  const stripeCount = 8;
  const width = 3.6 / stripeCount;
  for (let stripe = 0; stripe < stripeCount; stripe++) {
    const color = cel(stripe % 2 ? second : first);
    const left = -1.8 + (stripe + 0.5) * width;
    const cloth = createBox(width, 0.05, 2.1, 0.01);
    addPart(stall, cloth, color, [left, 2.72, 0.05]).rotation.x = 0.36;
    const flap: FlatPoint[] = [
      [-width / 2, 0],
      [width / 2, 0],
      [width / 2, -0.24],
      [0, -0.36],
      [-width / 2, -0.24],
    ];
    addPart(stall, createSlab(flap, 0.03), color, [left, 2.36, 1.03]);
  }
  const { between, pick } = createRandom(Math.round(x * 10) + 90);
  // Nothing that has a face. That would be impolite.
  for (let box = 0; box < 4; box++) {
    const place = [-1.2 + box * 0.8, 1, 0.15] as const;
    const crate = addThing(stall, place);
    addPart(
      crate,
      createBox(0.7, 0.24, 0.7, 0.01),
      cel(palette.palePlank),
      [0, 0.12, 0],
    );
    const color = pick(["#d9c9a0", "#c9402a", "#e0a24a", "#8fb63f"]);
    for (let item = 0; item < 5; item++) {
      const ball = createBall(between(0.11, 0.15), 10, 8);
      const spot = [
        (item % 3) * 0.2 - 0.2,
        0.28,
        item < 3 ? 0.14 : -0.1,
      ] as const;
      addPart(crate, ball, cel(color), spot);
    }
  }
}

const bulbCount = 13;

/** Bulbs on a rope from one stall to the other, above everybody's heads. */
function buildLights(square: Object3D): void {
  const rope = addThing(square);
  const from = new Vector3(-5.6, 4.5, -3.4);
  const to = new Vector3(5.6, 4.5, -3.4);
  const pointAt = (share: number) => {
    const point = from.clone().lerp(to, share);
    point.y -= 0.75 * 4 * share * (1 - share) - 0.5;
    return point;
  };
  const path = Array.from({ length: 9 }, (_, index) => pointAt(index / 8));
  const line = createTube(path, { radius: 0.022, segments: 40, sides: 6 });
  addPart(rope, line, cel(palette.ink));
  for (let bulb = 0; bulb < bulbCount; bulb++) {
    const { x, y, z } = pointAt((bulb + 0.5) / bulbCount);
    const socket = createCylinder(0.05, 0.06, 0.1, 10);
    addPart(rope, socket, cel(palette.iron), [x, y - 0.06, z]);
    const glass = createBall(0.11, 12, 9);
    const color = bulb % 3 === 1 ? "#ff9a5a" : palette.lampCore;
    addPart(rope, glass, flat(color), [x, y - 0.19, z]).castShadow = false;
  }
  for (const x of [-2.9, 2.9]) {
    addLightOnGround(
      square,
      [x, 0.012, wallZ + 1.9],
      1.9,
      0.7,
      palette.windowLight,
      0.35,
    );
  }
  addLightOnGround(square, [0, 0.008, 0.1], 3.1, 0.55, palette.lampLight, 0.22);
}

function buildGoods(square: Object3D): void {
  const left = addGroup(square, [-3.6, 0, -4.6]);
  addCrate(left, [0, 0, 0], 1, 0.15);
  addCrate(left, [0.1, 1, 0], 0.85, -0.2, palette.palePlank);
  addCrate(square, [4, 0, -4.7], 1, -0.2);
  addCrate(square, [-4, 0, 0.9], 0.9, 0.35);
  addCrate(square, [4.35, 0, 0.75], 0.95, -0.3);
  addCrate(square, [4.3, 0.95, 0.7], 0.7, 0.15, palette.palePlank);
  const barrel = addThing(square, [-4.9, 0, 1.6]);
  addPart(
    barrel,
    createCylinder(0.4, 0.4, 1.05, 26),
    cel("#2c93b8"),
    [0, 0.53, 0],
  );
  for (const y of [0.08, 0.53, 0.98]) {
    const hoop = createCylinder(0.43, 0.43, 0.08, 26);
    addPart(barrel, hoop, cel("#1f5a6c"), [0, y, 0]);
  }
}
