import type { Object3D } from "three";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addGroup,
  addPart,
  addRodDecal,
  addThing,
  layDown,
  toVector,
} from "../ink/parts.ts";
import {
  createBall,
  createBlock,
  createCutout,
  createCylinder,
  createDisc,
  createPanel,
  createTube,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";

/** Everything here is darker than by day, so that the light is on the gang. */
const night = {
  ground: "#2c4650",
  crack: "#1a2f3a",
  wall: "#4a2730",
  mortar: "#341a26",
  frame: "#1f1524",
  shutter: "#4b5f69",
  slat: "#34464f",
  roof: "#2a1826",
} as const;

const wallZ = -4.6;
const wallHeight = 5.4;
/** Where the spotlight hits the wall, right behind whoever is on top. */
const halo = { y: 3, radius: 2.15 };

/** The square in front of the market hall, at three in the morning. */
export function buildStageSet(set: Object3D): void {
  addGround(set);
  addSky(set);
  addHall(set);
  addSpotlights(set);
  addStall(set, -5.3, ["#a8402c", "#d9cba6"]);
  addStall(set, 5.5, ["#2f7f72", "#d9cba6"]);
  addBulbs(set);
}

function addGround(set: Object3D): void {
  layDown(addPart(set, createPanel(60, 40), cel(night.ground), [0, 0, 6]));
  const { between } = createRandom(77);
  for (let crack = 0; crack < 18; crack++) {
    let [x, z] = [between(-7, 7), between(-3.5, 5)];
    let heading = between(0, 2 * Math.PI);
    for (let part = 0; part < 3; part++) {
      const length = between(0.25, 0.7);
      const next = [
        x + Math.cos(heading) * length,
        z + Math.sin(heading) * length,
      ] as const;
      addRodDecal(
        set,
        toVector([x, 0.004, z]),
        toVector([next[0], 0.004, next[1]]),
        0.014,
        flat(night.crack),
      );
      [x, z] = next;
      heading += between(-0.9, 0.9);
    }
  }
}

/** The last stripe of the sunset is long gone. */
function addSky(set: Object3D): void {
  for (const [color, bottom] of [
    ["#7a2f2c", 0],
    ["#48213a", 5.9],
    ["#2c1a3a", 7],
    ["#191332", 8.3],
  ] as const) {
    addDecal(set, createPanel(60, 20), flat(color), [
      0,
      bottom + 10,
      -9 + bottom * 0.01,
    ]);
  }
  for (const [x, y, size] of [
    [-6.3, 8.9, 0.05],
    [-3.2, 8, 0.035],
    [2.6, 9.2, 0.045],
    [4.9, 7.9, 0.05],
    [7.2, 9, 0.035],
  ] as const) {
    addDecal(set, createDisc(size, 4), flat("#f6e9a6"), [x, y, -8.8]);
  }
}

function addHall(set: Object3D): void {
  const hall = addThing(set, [0, 0, wallZ]);
  addPart(hall, createBlock(30, wallHeight, 0.3), cel(night.wall), [
    0,
    wallHeight / 2,
    -0.15,
  ]);
  const { between } = createRandom(5);
  for (let row = 0; row < 46; row++) {
    const brick = createPanel(between(0.3, 0.7), 0.045);
    addDecal(hall, brick, flat(night.mortar), [
      between(-9, 9),
      between(0.3, wallHeight - 0.5),
      0.012,
    ]);
  }
  addPart(hall, createBlock(30.4, 0.32, 0.8), cel(night.roof), [
    0,
    wallHeight + 0.1,
    0.1,
  ]);
  // One of them still works.
  for (const [x, isLit] of [
    [-6.1, false],
    [-3.55, true],
    [3.55, false],
    [6.1, true],
  ] as const) {
    addDoor(hall, x, isLit);
  }
}

function addDoor(hall: Object3D, x: number, isLit: boolean): void {
  const door = addGroup(hall, [x, 0, 0]);
  const [width, height] = [1.9, 2.75];
  addPart(
    door,
    createBlock(width + 0.36, height + 0.2, 0.16),
    cel(night.frame),
    [0, height / 2 + 0.1, 0.02],
  );
  const panel = createPanel(width, height);
  const paint = isLit ? flat("#e0a52a") : cel(night.shutter);
  addDecal(door, panel, paint, [0, height / 2, 0.11]);
  const slatCount = isLit ? 3 : 10;
  for (let slat = 0; slat < slatCount; slat++) {
    const y = height - 0.13 - slat * 0.27;
    const color = isLit ? night.shutter : night.slat;
    const slatHeight = isLit ? 0.24 : 0.05;
    addDecal(door, createPanel(width, slatHeight), cel(color), [0, y, 0.12]);
  }
  if (!isLit) return;
  // Somebody is still working in there, or at least their goods are.
  for (const [left, boxWidth, boxHeight] of [
    [-0.9, 0.7, 0.95],
    [-0.1, 0.55, 0.55],
    [0.4, 0.5, 1.2],
  ] as const) {
    addDecal(door, createPanel(boxWidth, boxHeight), flat("#4f2c1a"), [
      left + boxWidth / 2,
      boxHeight / 2,
      0.125,
    ]);
  }
}

/** Two beams that cross on the podium, and what they leave on the wall. */
function addSpotlights(set: Object3D): void {
  const light = (opacity: number) => flat(palette.lampLight, { opacity });
  addDecal(set, createDisc(halo.radius, 48), light(0.3), [
    0,
    halo.y,
    wallZ + 0.03,
  ]);
  layDown(
    addDecal(set, createDisc(3.1, 48), light(0.22), [0, 0.012, 0.35]),
  ).scale.y = 0.62;
  for (const side of [-1, 1]) {
    const from: FlatPoint = [side * 6.4, 7.6];
    const beam: FlatPoint[] = [
      [from[0] - 0.16, from[1]],
      [from[0] + 0.16, from[1]],
      [side * 1.15, 0.9],
      [-side * 1.5, 1.5],
    ];
    addDecal(set, createCutout(beam), light(0.1), [0, 0, -1.7]);
  }
}

function addStall(
  set: Object3D,
  x: number,
  [stripe, cloth]: readonly [string, string],
): void {
  const stall = addThing(set, [x, 0, -1.9], x < 0 ? 0.28 : -0.28);
  const wood = cel("#6d4426");
  const [halfWidth, depth] = [1.35, 1.3];
  for (const side of [-1, 1]) {
    addPart(stall, createBlock(0.1, 2.5, 0.1), wood, [
      side * halfWidth,
      1.25,
      depth / 2,
    ]);
    addPart(stall, createBlock(0.1, 2.9, 0.1), wood, [
      side * halfWidth,
      1.45,
      -depth / 2,
    ]);
  }
  const awning = addGroup(stall, [0, 2.72, 0.05]);
  awning.rotation.x = 0.26;
  const stripeCount = 8;
  const stripeWidth = (2 * halfWidth + 0.4) / stripeCount;
  for (let index = 0; index < stripeCount; index++) {
    const across = (index - (stripeCount - 1) / 2) * stripeWidth;
    const paint = cel(index % 2 ? cloth : stripe);
    addPart(awning, createBlock(stripeWidth, 0.05, depth + 0.7), paint, [
      across,
      0,
      0,
    ]);
    // The edge hangs down in front.
    const flap: FlatPoint[] = [
      [-stripeWidth / 2, 0],
      [stripeWidth / 2, 0],
      [stripeWidth / 2, -0.2],
      [0, -0.32],
      [-stripeWidth / 2, -0.2],
    ];
    const edge = addPart(awning, createCutout(flap), paint, [
      across,
      0,
      (depth + 0.7) / 2 + 0.03,
    ]);
    edge.rotation.x = -0.26;
  }
  addPart(
    stall,
    createBlock(2 * halfWidth + 0.2, 0.75, depth),
    wood,
    [0, 0.375, 0.1],
  );
  const { between, pick } = createRandom(x < 0 ? 3 : 8);
  for (let goods = 0; goods < 26; goods++) {
    const color = pick(["#8a9c3e", "#b5402c", "#c98a2e", "#6d4a86"]);
    const size = between(0.13, 0.19);
    addPart(stall, createBall(size, 10, 7), cel(color), [
      between(-halfWidth + 0.15, halfWidth - 0.15),
      0.8 + between(0, 0.12),
      between(-0.35, 0.65),
    ]);
  }
}

/** Two chains of bulbs across the square. */
function addBulbs(set: Object3D): void {
  for (const [from, to, sag, z] of [
    [-7.4, 0.2, 0.75, -3.1],
    [-0.2, 7.6, 0.6, -3],
  ] as const) {
    const heightAt = (share: number) => 5.75 - sag * 4 * share * (1 - share);
    const placeAt = (share: number) =>
      toVector([from + (to - from) * share, heightAt(share), z]);
    const points = Array.from({ length: 9 }, (_, index) => placeAt(index / 8));
    const wire = addThing(set);
    addPart(
      wire,
      createTube(points, { radius: 0.018, segments: 24, sides: 5 }),
      cel(palette.ink),
    );
    for (let bulb = 0; bulb < 9; bulb++) {
      const { x, y } = placeAt((bulb + 0.5) / 9);
      const socket = createCylinder(0.035, 0.035, 0.09, 6);
      addPart(wire, socket, cel(night.frame), [x, y - 0.06, z]);
      addPart(wire, createBall(0.085, 10, 8), flat(palette.lampCore), [
        x,
        y - 0.17,
        z,
      ]);
    }
  }
}
