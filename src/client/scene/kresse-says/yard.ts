import type { Object3D } from "three";
import { findSpot } from "../../../shared/minigames/kresse-says.ts";
import {
  addContainer,
  addCrate,
  addLamp,
  addLightOnGround,
  createHazardStripes,
} from "../district/props.ts";
import { addBulbs } from "../district/stock.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addPart,
  addRod,
  addThing,
  layDown,
  toVector,
} from "../ink/parts.ts";
import { addStandingBarrel } from "../minigame/hall-props.ts";
import { addStreet, addSunset } from "../minigame/yard-props.ts";
import {
  createBall,
  createBox,
  createCutout,
  createCylinder,
  createPanel,
  createRing,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { fenceZ, hostPlace, signPlace } from "./measures.ts";

/** The yard behind the compost works, where nobody comes by choice. */
export function buildYard(yard: Object3D, figureCount: number): void {
  addSunset(yard);
  addStreet(yard, { seed: 41, left: -7, right: 7, back: -3.4, front: 4 });
  buildFence(yard);
  buildStage(yard);
  buildHeaps(yard);
  buildSpots(yard, figureCount);
  addLamp(yard, -7.4, -3.1);
  addLamp(yard, 7.4, -3.1);
  addBulbs(yard, [-7, 4.55, -3.4], [7, 4.55, -3.4], 0.35, 15);
  addLightOnGround(yard, [0, 0.008, 0.5], 4.6, 0.5, palette.lampLight, 0.2);
}

/** Tin that has seen a lot, and what looks over it. */
function buildFence(yard: Object3D): void {
  const { between, pick } = createRandom(8);
  const wall = addThing(yard, [0, 0, fenceZ]);
  const count = 26;
  for (let sheet = 0; sheet < count; sheet++) {
    const x = (sheet - (count - 1) / 2) * 0.86;
    const height = 2.5 + between(-0.12, 0.2);
    const color = pick(["#8c4a34", "#7d4232", "#9a5238", "#5f7d80"]);
    const board = createBox(0.84, height, 0.07, 0.01);
    const part = addPart(wall, board, cel(color), [x, height / 2, 0]);
    part.rotation.z = between(-0.012, 0.012);
    for (const groove of [-0.2, 0.06, 0.28]) {
      const line = createPanel(0.045, height - 0.16);
      addDecal(wall, line, flat("#4d2a26"), [x + groove, height / 2, 0.04]);
    }
  }
  for (const y of [0.5, 2.05]) {
    const rail = createBox(count * 0.86, 0.1, 0.08, 0.01);
    addPart(wall, rail, cel("#3a2430"), [0, y, 0.07]);
  }
  addContainer(yard, [-6.2, 0, fenceZ - 2.6], 5.2, ["#2f7f92", "#1f5a6c"]);
  addContainer(yard, [-5.6, 1.5, fenceZ - 2.8], 4.2, ["#c9402a", "#9a2a1c"]);
  addContainer(yard, [6.4, 0, fenceZ - 2.6], 5.4, ["#74842c", "#566322"]);
  addContainer(yard, [6.9, 1.5, fenceZ - 2.8], 4, ["#ef7d1a", "#a85312"]);
  // The works themselves: a chimney and a drum that has to turn.
  const works = addThing(yard, [0.4, 0, fenceZ - 3.6]);
  addPart(works, createBox(6.4, 3.3, 2, 0.03), cel("#5b3340"), [0, 1.65, 0]);
  addPart(works, createBox(6.8, 0.24, 2.5, 0.03), cel("#3a2430"), [0, 3.4, 0]);
  addPart(
    works,
    createCylinder(0.36, 0.48, 3.4, 22),
    cel("#7d4232"),
    [3.6, 4, -0.2],
  );
  const band = createCylinder(0.41, 0.42, 0.36, 22);
  addPart(works, band, cel(palette.bone), [3.6, 5.1, -0.2]);
}

/** Three crates and a few boards: the best seat she could get. */
function buildStage(yard: Object3D): void {
  const { x, y, z } = hostPlace;
  addCrate(yard, [x, 0, z], y, 0.06);
  addCrate(yard, [x + 1.18, 0, z - 0.1], 0.9, -0.24, palette.palePlank);
  const stripes = createHazardStripes(1.2, 0.16, 8);
  addDecal(yard, createPanel(1.2, 0.16), cel("#ffffff", { drawing: stripes }), [
    x,
    y - 0.1,
    z + y / 2 + 0.07,
  ]).rotation.y = 0.06;
  // What holds the sign, whatever hangs there at the moment
  const stand = addThing(yard, [signPlace.x, 0, signPlace.z - 0.16]);
  const wood = cel(palette.oldWood);
  addPart(stand, createBox(0.16, signPlace.y, 0.12, 0.01), wood, [
    0,
    signPlace.y / 2,
    0,
  ]);
  for (const side of [-1, 1]) {
    addRod(
      stand,
      toVector([side * 0.85, 0, 0.1]),
      toVector([0, 1.5, 0]),
      0.05,
      wood,
    );
    addRod(
      stand,
      toVector([0, 1.9, 0.02]),
      toVector([side * 1.28, 1.98, 0.3]),
      0.04,
      cel(palette.iron),
    );
  }
}

/** Compost for a whole season, and who is still alive in there. */
function buildHeaps(yard: Object3D): void {
  const { between, pick } = createRandom(33);
  for (const [x, z, size] of [
    [-5.2, -3.6, 1.25],
    [5.4, -3.7, 1.35],
    [-6.9, -1.6, 0.95],
    [7, -1.4, 0.9],
  ] as const) {
    const heap = addThing(yard, [x, 0, z]);
    const mound = createBall(size, 18, 10);
    addPart(heap, mound, cel("#4a2f1e")).scale.y = 0.72;
    for (let scrap = 0; scrap < 14; scrap++) {
      const angle = between(0.1, Math.PI - 0.1);
      const lift = between(0.15, 1.2);
      const place = [
        Math.cos(angle) * size * Math.cos(lift),
        Math.sin(lift) * size * 0.74,
        Math.sin(angle) * size * Math.cos(lift),
      ] as const;
      const color = pick(["#8fb04a", "#e0a24a", "#c9402a", "#d9cfae"]);
      const piece = createBall(between(0.07, 0.14), 8, 6);
      const part = addPart(heap, piece, cel(color), place);
      part.scale.set(1.3, 0.55, 1);
      part.rotation.set(between(0, 3), between(0, 3), 0);
    }
    const fork = cel(palette.oldWood);
    if (size > 1.1) {
      const top = toVector([0.5 * Math.sign(-x), size * 1.5, 0.5]);
      addRod(heap, toVector([0, size * 0.6, 0.2]), top, 0.035, fork);
    }
  }
  addStandingBarrel(yard, [-3.7, 0, -3.9]);
  addStandingBarrel(yard, [4.2, 0, -4.1]);
  addCrate(yard, [-4.3, 0, -2.7], 0.85, 0.3);
}

/** Somebody has painted where to stand, and where one can hop from there. */
function buildSpots(yard: Object3D, figureCount: number): void {
  const paint = flat("#d9e2d6");
  const arrow: FlatPoint[] = [
    [0.13, 0],
    [-0.05, 0.13],
    [-0.05, -0.13],
  ];
  for (let position = 0; position < figureCount; position++) {
    const { x, z } = findSpot(position, figureCount);
    const ring = createRing(0.5, 0.03, 4, 30);
    layDown(addDecal(yard, ring, paint, [x, 0.012, z])).scale.set(1, 0.85, 0.1);
    for (const side of [-1, 1]) {
      const place = [x + side * 0.68, 0.012, z] as const;
      const tip = layDown(addDecal(yard, createCutout(arrow), paint, place));
      if (side < 0) tip.rotation.z = Math.PI;
    }
  }
}
